import type {APIRequestContext, Locator, Page} from '@playwright/test';
const {test: base, expect}: typeof import('@playwright/test') = require('@playwright/test');
const {readFile} = require('node:fs/promises');
const {packages} = require('../../../package-lock.json');

const button = (root: Page | Locator, name: string) => root.getByRole('button', {name, exact: true});
const field = (page: Page) => page.locator('.tw-chat-form').getByLabel('メッセージ', {exact: true});
const message = (page: Page) => page.locator('.tw-chat-message').first();

async function checkDeployment(request: APIRequestContext) {
    const response = await request.get('build-info.json?chat_e2e=' + Date.now(), {
        headers: {'Cache-Control': 'no-cache'}, timeout: 10_000
    });
    expect(response.ok()).toBe(true);
    const info = await response.json();
    expect(info.siteRepository).toBe('https://github.com/kubohiroya/turbowarp-plus-editor');
    expect(info.siteRevision).toBe(process.env.E2E_EXPECT_SITE_REVISION);
    for (const name of ['turbowarp-plus-editor-workbench', 'turbowarp-plus-editor-chat', 'webrtc-group-chat']) {
        const pkg = '@kubohiroya/' + name;
        const version = packages['node_modules/' + pkg].version;
        expect(info.familyNotices.packages).toContain(pkg + '@' + version);
    }
}

// Only count frames for the collaboration relay. The socket URL identifies the room.
function observeRelay(page: Page) {
    const origin = require('../../../config/chat-relay.json').origin.replace(/^https:/, 'wss:');
    const status = {state: 'idle', attempts: 0, sent: 0, received: 0, errors: 0};
    page.on('websocket', socket => {
        const url = new URL(socket.url());
        if (url.origin !== origin || !url.pathname.startsWith('/v1/rooms/')) return;
        const attempt = ++status.attempts;
        status.state = 'connecting';
        const count = (direction: 'sent' | 'received') => {
            if (attempt !== status.attempts) return;
            status.state = 'open';
            status[direction]++;
        };
        socket.on('framesent', () => count('sent'));
        socket.on('framereceived', () => count('received'));
        socket.on('socketerror', () => status.errors++);
        socket.on('close', () => {
            if (attempt === status.attempts) status.state = 'closed';
        });
    });
    return status;
}

type Relay = Record<'host' | 'guest', ReturnType<typeof observeRelay>>;

function checkRelay(relay: Relay, atAdmission?: Relay) {
    for (const side of ['host', 'guest'] as const) {
        const peer = relay[side];
        const label = `${side} WebSocket ${atAdmission ? 'before leaving' : 'after admission'}`;
        expect(peer.state, `${label}: state`).toBe('open');
        expect(peer.attempts, `${label}: connection attempts`).toBe(1);
        expect(peer.errors, `${label}: errors`).toBe(0);
        // Frame totals vary with heartbeats and attachment chunking.
        for (const direction of ['sent', 'received'] as const) {
            expect(peer[direction], `${label}: frames ${direction}`).toBeGreaterThan(atAdmission?.[side][direction] ?? 0);
        }
    }
}

// Chat uses WebSockets. This independent browser check never exchanges SDP or sends chat data.
async function gatherCandidates(page: Page, origin: string) {
    await page.context().grantPermissions(['camera'], {origin});
    try {
        return await page.evaluate(async () => {
            const peer = new RTCPeerConnection({iceServers: []});
            let direct = 0;
            let mdns = 0;
            let timer: number | undefined;
            try {
                const complete = new Promise<void>(resolve => {
                    timer = window.setTimeout(resolve, 10_000);
                    peer.onicecandidate = ({candidate}) => {
                        if (!candidate) return resolve();
                        if (candidate.type !== 'host' || !candidate.address) return;
                        if (candidate.address.endsWith('.local')) mdns++;
                        else direct++;
                    };
                });
                peer.createDataChannel('candidate-check');
                await peer.setLocalDescription(await peer.createOffer());
                await complete;
                return {gathering: peer.iceGatheringState, direct, mdns};
            } finally {
                window.clearTimeout(timer);
                peer.close();
            }
        });
    } catch {
        return {gathering: 'error', direct: 0, mdns: 0};
    } finally {
        await page.context().clearPermissions();
    }
}

async function leave(page: Page) {
    const exit = button(page, '退出');
    if (!await exit.isVisible()) return;
    await exit.click();
    await button(page.locator('.tw-chat-question'), '退出').click();
    await expect(field(page)).toBeHidden();
}

// Fixture teardown gets its own timeout even if a step times out. Leave the host last.
const test = base.extend<{session: {guest: Page; relay: Relay}}>({
    session: async ({browser, page}, use) => {
        const guest = await browser.newPage();
        const relay = {host: observeRelay(page), guest: observeRelay(guest)};
        try {
            await use({guest, relay});
        } finally {
            console.log('Chat WebSocket relay', JSON.stringify(relay));
            try {
                await leave(guest);
                if (await field(page).isVisible()) {
                    await expect(page.locator('.tw-chat-people li')).toHaveCount(1);
                }
            } finally {
                try {
                    await leave(page);
                } finally {
                    await guest.close();
                }
            }
        }
    }
});

async function join(host: Page, guest: Page, editor: string) {
    await host.goto(editor, {waitUntil: 'domcontentloaded'});
    await host.getByText('パネル', {exact: true}).click();
    await host.getByText('チャット', {exact: true}).hover();
    await host.getByText('引出しで表示', {exact: true}).filter({visible: true}).click();
    await host.getByLabel('表示する名前').fill('確認A');
    await button(host, '新しい部屋を作る').click();
    await expect(host.getByText('🔒 暗号化', {exact: true})).toBeVisible();

    await host.context().grantPermissions(['clipboard-write', 'clipboard-read'], {origin: new URL(editor).origin});
    await button(host, '招待リンクをコピー').click();
    await expect(button(host, 'コピーしました')).toBeVisible();
    const invitation = await host.evaluate(() => navigator.clipboard.readText());
    if (!invitation.startsWith(editor + '#twPlusChat=')) throw new Error('Invalid chat invitation');
    // Do not include Playwright's navigation error with the private fragment in CI logs.
    try {
        await guest.goto(invitation, {waitUntil: 'domcontentloaded'});
    } catch {
        throw new Error('Could not open the chat invitation');
    }
    await guest.getByLabel('表示する名前').fill('確認B');
    await button(guest, '参加を申し込む').click();
    await expect(host.getByText('「確認B」さんが参加を申し込んでいます。')).toBeVisible();
    await button(host, '入れる').click();
    await expect(field(guest)).toBeVisible();
    await expect(guest.getByText('🔒 暗号化', {exact: true})).toBeVisible();
}

async function share(sender: Page, receiver: Page, name: string, mimeType: string, buffer: Buffer) {
    await sender.locator('.tw-chat-form input[type=file]').setInputFiles({name, mimeType, buffer});
    const link = receiver.locator(`.tw-chat-bubble a[download="${name}"]`);
    await expect(link).toBeVisible();
    const image = link.locator('..').locator('img');
    if (mimeType === 'image/png') {
        await expect(image).toBeVisible();
        await image.scrollIntoViewIfNeeded();
        await expect.poll(() => image.evaluate((img: HTMLImageElement) =>
            img.naturalWidth > img.width && img.width > 0 && img.naturalHeight > img.height && img.height > 0
        )).toBe(true);
    } else {
        await expect(image).toHaveCount(0);
    }
    const [download] = await Promise.all([receiver.waitForEvent('download'), link.click()]);
    expect(download.suggestedFilename()).toBe(name);
    expect(buffer.equals(await readFile(await download.path()))).toBe(true);
}

test('published chat connects two editors and shares links, reactions and files', async ({page, session, request, baseURL}) => {
    const {guest, relay} = session;
    // Only the read-only metadata check may retry while the Pages CDN catches up.
    await expect(() => checkDeployment(request)).toPass({timeout: 60_000, intervals: [3000, 5000]});
    console.log('Verified Pages revision and locked chat packages:', process.env.E2E_EXPECT_SITE_REVISION);
    let pageErrors = 0;
    for (const peer of [page, guest]) peer.on('pageerror', () => pageErrors++);
    await test.step('Create an encrypted room, invite and admit a second profile', () =>
        join(page, guest, new URL('editor.html', baseURL).href));
    checkRelay(relay);
    const atAdmission = structuredClone(relay);

    await test.step('Link HTTP and HTTPS on both sides and open a new tab', async () => {
        const https = new URL('build-info.json', baseURL).href;
        const http = 'http://example.org/demo?x=1';
        await field(page).fill(`リンクの確認 ${https} と ${http}。`);
        await field(page).press('Enter');
        for (const peer of [page, guest]) {
            const links = message(peer).getByRole('link');
            await expect(links).toHaveText([https, http]);
            for (const [index, href] of [https, http].entries()) {
                await expect(links.nth(index)).toHaveAttribute('href', href);
                await expect(links.nth(index)).toHaveAttribute('target', '_blank');
                await expect(links.nth(index)).toHaveAttribute('rel', /\bnoopener\b/);
            }
        }
        const [tab] = await Promise.all([guest.waitForEvent('popup'), message(guest).getByRole('link').first().click()]);
        await expect(tab).toHaveURL(https);
        await tab.close();
    });

    await test.step('Count and undo reactions on both sides', async () => {
        for (const [actor, count] of [[guest, 1], [page, 2], [guest, 1], [page, 0]] as const) {
            await message(actor).getByRole('button', {name: /^👍/}).click();
            for (const peer of [page, guest]) {
                await expect(button(message(peer), count ? '👍 ' + count : '👍')).toBeVisible();
            }
        }
    });

    await test.step('Preview a PNG and compare downloaded bytes in both directions', async () => {
        // Use a synthetic image, never a screenshot of the editor or invitation.
        const png = await guest.evaluate(() => {
            const canvas = document.createElement('canvas');
            canvas.width = 640;
            canvas.height = 320;
            canvas.getContext('2d')!.fillRect(0, 0, 320, 320);
            return canvas.toDataURL().split(',')[1];
        });
        await share(guest, page, 'preview.png', 'image/png', Buffer.from(png, 'base64'));
        await share(page, guest, 'test.txt', 'text/plain', Buffer.from('Plus Editor 共有テスト\n'));
    });
    await test.step('Check direct ICE candidates independently of the chat relay', async () => {
        const origin = new URL(baseURL!).origin;
        const [host, visitor] = await Promise.all([page, guest].map(peer => gatherCandidates(peer, origin)));
        console.log('WebRTC candidate check', JSON.stringify({host, guest: visitor}));
        expect(host.direct, 'Host needs a direct host candidate').toBeGreaterThan(0);
        expect(visitor.direct, 'Guest needs a direct host candidate').toBeGreaterThan(0);
    });
    await checkDeployment(request);
    expect(pageErrors, 'Uncaught exceptions in the two editors').toBe(0);
    checkRelay(relay, atAdmission);
});
