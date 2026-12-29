import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {chromium, expect, type Page} from '@playwright/test';
import {verifyWebEditor} from '../scripts/site/editor-revision.ts';
import {lookAt} from './fixtures/front-tab.ts';
import {writeNativeGitProject} from './fixtures/git-native-project.ts';

const origin = 'http://localhost:41015';
const prefix = '/turbowarp-plus-editor/';
const bff = 'https://bff.git.test';
const proxy = 'https://proxy.git.test';
const remote = 'https://github.com/owner/project.git';
const oauthState = 's'.repeat(43);
const ticket = oauthState + '.' + 't'.repeat(43);
const bearer = oauthState + '.' + 'b'.repeat(43);
const editor = origin + prefix + 'editor.html?lang=en&twPlusStandardLayout=1';
const mime = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
    '.svg': 'image/svg+xml', '.png': 'image/png', '.wav': 'audio/wav', '.wasm': 'application/wasm'};

test('GitHub connection settings isolate the selected provider and keep the working tree intact', {timeout: 120000}, async t => {
    const build = process.env.E2E_PROJECT_FOLDER_BUILD;
    assert.ok(build && path.isAbsolute(build), 'Set E2E_PROJECT_FOLDER_BUILD to the built Editor directory');
    await verifyWebEditor(build);
    const folder = await mkdtemp(path.join(process.platform === 'darwin' ? '/private/tmp' : tmpdir(), 'tw-git-connection-'));
    t.after(() => rm(folder, {recursive: true, force: true}));
    const {filename: projectPath, project} = await writeNativeGitProject(folder);
    const git = (...args: string[]) => execFileSync('git', args, {cwd: folder, encoding: 'utf8'}).trim();
    git('init', '-q');
    git('add', '.');
    git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', 'fixture');
    git('remote', 'add', 'origin', remote);
    project.targets[0].volume = 71;
    await writeFile(projectPath, JSON.stringify(project, null, 2) + '\n');
    const files = [projectPath, path.join(folder, '.git/config'), path.join(folder, '.git/index'), path.join(folder, '.git/HEAD')];
    const before = await Promise.all(files.map(file => readFile(file)));

    const args = ['--enable-experimental-web-platform-features', '--enable-unsafe-swiftshader'];
    if (process.platform === 'darwin') args.push('--single-process', '--no-zygote', '--disable-crash-reporter');
    const browser = await chromium.launch({headless: true, args});
    t.after(() => browser.close());
    t.diagnostic('Chromium ' + browser.version());
    const context = await browser.newContext({viewport: {width: 1280, height: 920}});
    const page = await context.newPage();
    const failures: string[] = [];
    page.on('pageerror', error => failures.push(error.message));
    const requests: {method: string; url: string; authorization?: string; body: unknown}[] = [];
    let failCloudflare = true;
    let finishCloudflare = false;
    await page.context().route('**/*', async route => {
        const request = route.request();
        const url = new URL(request.url());
        if (url.origin === bff) {
            const method = request.method();
            const headers = {'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET,POST,DELETE',
                'Access-Control-Allow-Headers': 'Authorization,Content-Type'};
            if (method === 'OPTIONS') return route.fulfill({status: 204, headers});
            requests.push({method, url: url.pathname, authorization: (await request.allHeaders()).authorization,
                body: request.postDataJSON()});
            if (method === 'POST' && url.pathname === '/v1/git-auth/start') {
                if (failCloudflare) return route.fulfill({status: 502, headers});
                return route.fulfill({headers, json: {ticket,
                    authorizationUrl: 'https://github.com/login/oauth/authorize?state=' + oauthState}});
            }
            if (url.pathname === '/v1/git-auth/session') {
                if (method === 'DELETE') return route.fulfill({status: 204, headers});
                if (method === 'GET' && !finishCloudflare) return route.fulfill({status: 202, headers});
                if (method === 'GET') return route.fulfill({headers, json: {connection: {mode: 'cloudflare', proxyOrigin: proxy},
                    account: {id: 2, login: 'cloud-account'}, bearer, expiresAt: Date.now() + 60_000}});
            }
            return route.fulfill({status: 404, headers});
        }
        if (url.origin !== origin || !url.pathname.startsWith(prefix)) return route.abort();
        const filename = path.resolve(build, decodeURIComponent(url.pathname.slice(prefix.length)));
        if (!filename.startsWith(build + path.sep)) return route.abort();
        const body = await readFile(filename).catch(() => null);
        if (body === null) return route.fulfill({status: 404});
        return route.fulfill({body, contentType: mime[path.extname(filename) as keyof typeof mime] || 'application/octet-stream'});
    });
    const installDesktopFixture = (target: Page) => target.addInitScript(() => {
        const view = window as any;
        const fixture = {calls: [] as unknown[][], failBegin: true, failDisconnect: false,
            helperAvailable: true, failPat: true, directory: undefined as FileSystemHandle | undefined};
        view.gitConnectionFixture = fixture;
        const session = () => ({
            connection: {mode: 'desktop', proxyOrigin: 'http://127.0.0.1:49152'},
            account: {id: 1, login: 'desktop-account'}, bearer: 'd'.repeat(43), expiresAt: Date.now() + 60_000
        });
        if (new URLSearchParams(location.search).has('desktopAuthFixture')) {
            view.EditorPreload = {externalYaml: {async open() {return null;}}, localGit: null, localGitAuth: {
                async getAuthMethods(target?: string) {
                    return target && fixture.helperAvailable ?
                        ['fine-grained-pat', 'git-credential-helper'] : ['fine-grained-pat'];
                },
                async connectPersonalAccessToken(url: string, remember: boolean) {
                    fixture.calls.push(['pat', url, remember]);
                    if (fixture.failPat) {
                        fixture.failPat = false;
                        throw new Error('REAUTH_REQUIRED');
                    }
                    return {status: 'connected'};
                },
                async connectGitCredential(url: string, login: string) {
                    fixture.calls.push(['helper', url, login]);
                    return null;
                },
                async authorizeRepository(url: string, write: boolean, review?: boolean) {
                    fixture.calls.push(['authorize', url, write, review]);
                    return session();
                },
                async getSession() {return session();},
                async disconnect() {fixture.calls.push(['disconnect']);}
            }};
        } else {
            // Desktop opens one slot for each account and signs in there.
            const auth = {
                async begin() {
                    fixture.calls.push(['begin']);
                    if (fixture.failBegin) {fixture.failBegin = false; throw new Error('GIT_UNAVAILABLE');}
                    return {userCode: 'TEST-CODE', verificationUri: 'https://github.com/login/device', expiresAt: Date.now() + 60_000};
                },
                async finish() {fixture.calls.push(['finish']);},
                async authorizeRepository(_slot: string, url: string, write: boolean) {
                    fixture.calls.push(['authorize', url, write]);
                    return session();
                },
                async getSession() {return session();},
                async disconnect() {
                    fixture.calls.push(['disconnect']);
                    if (fixture.failDisconnect) throw new Error('GIT_UNAVAILABLE');
                }
            };
            view.EditorPreload = {externalYaml: {async open() {return null;}},
                localGit: {...auth, authorizeRepository: auth.authorizeRepository.bind(null, 'primary')},
                localGitAccounts: {...auth, async create() {fixture.calls.push(['create']); return crypto.randomUUID();}}};
        }
        for (const type of ['dragenter', 'dragover', 'drop']) {
            window.addEventListener(type, async event => {
                event.preventDefault();
                event.stopImmediatePropagation();
                if (type === 'drop') {
                    const item = (event as DragEvent).dataTransfer!.items[0] as DataTransferItem & {
                        getAsFileSystemHandle(): Promise<FileSystemHandle>;
                    };
                    fixture.directory = await item.getAsFileSystemHandle();
                }
            }, {capture: true});
        }
        view.showDirectoryPicker = async () => fixture.directory;
    });
    await installDesktopFixture(page);
    const choose = async (target: Page, checkRoute = false) => {
        await target.getByText('File', {exact: true}).click();
        const menuBar = target.locator('[class*="menu-bar_menu-bar_"]');
        if (checkRoute) {
            await expect(menuBar.getByRole('button', {name: 'GitHub Connection Settings…', exact: true})).toHaveCount(0);
        }
        await menuBar.getByRole('button', {name: 'Open from Another Location', exact: true}).click();
        await menuBar.getByRole('button', {name: 'Open Folder…', exact: true}).click({timeout: 8000});
    };
    const showHistory = async (target: Page) => {
        const history = target.getByRole('toolbar', {name: 'Drawer views', exact: true})
            .getByRole('button', {name: 'Git history', exact: true});
        if (await history.getAttribute('aria-pressed') !== 'true') await history.click();
    };
    const showSettings = async (target: Page) => {
        await showHistory(target);
        const dialog = target.getByRole('dialog', {name: 'Repository GitHub connection'});
        // Just after the folder opens, the panel may still be reading its repository.
        await expect(async () => {
            if (!await dialog.isVisible()) await target.locator('[data-drawer-content]')
                .getByRole('button', {name: 'Connect to GitHub…', exact: true}).click({timeout: 1000});
            await expect(dialog).toBeVisible({timeout: 1000});
        }).toPass({timeout: 10000});
        return dialog;
    };
    const connectionMode = (target: Page) => target.getByRole('button', {name: 'Connection Mode…', exact: true});
    const showPreferences = async (target: Page) => {
        await showHistory(target);
        await connectionMode(target).click();
        return target.getByRole('dialog', {name: 'GitHub connection settings'});
    };
    const close = (dialog: ReturnType<Page['getByRole']>) => dialog.getByRole('button', {name: 'Close', exact: true}).click();
    await page.goto(editor);
    await page.waitForFunction(() => Boolean(window.vm?.runtime.getTargetForStage()), null, {timeout: 45000});
    const preferences = await showPreferences(page);
    const defaultMode = preferences.getByRole('combobox', {name: 'Default connection mode'});
    await expect(defaultMode).toHaveValue('desktop');
    await defaultMode.selectOption('cloudflare');
    await close(preferences);
    await expect(connectionMode(page)).toBeFocused();
    await page.reload();
    await expect(await showPreferences(page)).toBeVisible();
    await expect(defaultMode).toHaveValue('cloudflare');
    await defaultMode.selectOption('desktop');
    await close(preferences);
    const cdp = await page.context().newCDPSession(page);
    for (const type of ['dragEnter', 'dragOver', 'drop'] as const) {
        await cdp.send('Input.dispatchDragEvent', {type, x: 100, y: 100,
            data: {items: [], files: [folder], dragOperationsMask: 1}});
    }
    await page.waitForFunction(() => (window as any).gitConnectionFixture.directory?.kind === 'directory');
    await choose(page, true);
    const panel = await showSettings(page);
    const mode = panel.getByRole('listitem').filter({hasText: 'Authentication relay'});
    const accountName = panel.getByRole('listitem').filter({hasText: 'GitHub account'}).locator('strong');
    await expect(panel.getByRole('link', {name: 'owner/project'})).toBeVisible();
    const status = panel.locator('[data-git-connection-state]');
    const deviceCode = panel.getByRole('button', {name: 'Authenticate with a GitHub device code'});
    const connect = panel.getByRole('button', {name: 'Connect to GitHub'});
    await expect(mode).toContainText('Desktop local');
    await expect(deviceCode).toBeEnabled();
    assert.equal(requests.length, 0);
    await deviceCode.click();
    await expect(panel.getByRole('alert')).toContainText('Retry using the selected connection');
    await expect(mode).toContainText('Desktop local');
    await deviceCode.click();
    await expect(page.getByRole('img', {name: 'Device code TEST-CODE'})).toBeVisible();
    // A finished sign-in closes the settings; reopening them shows the connection.
    await expect(panel).toHaveCount(0);
    await showSettings(page);
    await expect(status).toHaveText('🟢 Connected');
    await expect(accountName).toHaveText('desktop-account');
    await expect(mode).toHaveAttribute('title', 'http://127.0.0.1:49152');
    assert.equal(requests.length, 0);

    const setNextConnectionMode = async (next: string) => {
        const preferencesTab = await context.newPage();
        await installDesktopFixture(preferencesTab);
        await preferencesTab.goto(editor);
        const nextPreferences = await showPreferences(preferencesTab);
        await nextPreferences.getByRole('combobox', {name: 'Default connection mode'}).selectOption(next);
        await close(nextPreferences);
        await preferencesTab.close();
    };
    await close(panel);
    await setNextConnectionMode('cloudflare');
    await showSettings(page);
    await expect(status).toHaveText('🟢 Connected');
    await expect(mode).toContainText('Desktop local');
    assert.equal(requests.length, 0);
    await page.evaluate(() => {(window as any).gitConnectionFixture.failDisconnect = true;});
    const disconnect = panel.getByRole('button', {name: 'Disconnect', exact: true});
    await disconnect.click();
    await expect(panel.getByRole('alert')).toContainText('Retry using the selected connection');
    // Access stops at once. The account list keeps the revocation that still has to be retried.
    await expect(status).toHaveText('🔴 Disconnected');
    await close(panel);
    await page.evaluate(() => {(window as any).gitConnectionFixture.failDisconnect = false;});
    await page.getByRole('button', {name: /^Accounts — /}).click();
    await page.getByRole('menuitem', {name: 'Manage accounts', exact: true}).click();
    const accounts = page.getByRole('dialog', {name: 'Accounts', exact: true});
    await accounts.getByRole('button', {name: 'Retry revocation'}).click();
    await expect(accounts.getByRole('button', {name: 'Retry revocation'})).toHaveCount(0);
    await close(accounts);
    await showSettings(page);
    await expect(status).toHaveText('🔴 Disconnected');
    await expect(mode).toContainText('Cloudflare');
    assert.equal(requests.length, 0);
    await connect.click();
    await expect(panel.getByRole('alert')).toContainText('Retry using the selected connection');
    await expect(mode).toContainText('Cloudflare');
    failCloudflare = false;
    const opening = page.waitForEvent('popup');
    await connect.click();
    const authorization = await opening;
    await expect(status).toHaveText('🟡 Waiting for GitHub');
    // The link returns when the authorization tab is closed before GitHub answers.
    await authorization.close();
    await expect(panel.getByRole('link', {name: 'Open GitHub authorization'})).toHaveAttribute('href',
        'https://github.com/login/oauth/authorize?state=' + oauthState + '&prompt=select_account');
    finishCloudflare = true;
    await expect(panel).toHaveCount(0);
    await showSettings(page);
    await expect(status).toHaveText('🟢 Connected');
    await expect(accountName).toHaveText('cloud-account');
    await disconnect.click();
    await expect(status).toHaveText('🔴 Disconnected');
    await close(panel);
    await setNextConnectionMode('desktop');

    assert.deepEqual(await page.evaluate(() => (window as any).gitConnectionFixture.calls), [
        // Ending a connection stops it and then removes its slot. The sign-out that failed never reached its slot.
        ['create'], ['begin'], ['disconnect'], ['disconnect'],
        ['create'], ['begin'], ['finish'], ['authorize', remote, true], ['disconnect'], ['disconnect'], ['disconnect']
    ]);
    // The settings check a waiting sign-in repeatedly; the number of checks depends on timing.
    const sent = requests.map(({method, url, authorization, body}) => [method, url, authorization, body]);
    assert.deepEqual(sent.filter(([method], index) => method !== 'GET' || sent[index - 1]?.[0] !== 'GET'), [
        ...Array.from({length: 2}, () => ['POST', '/v1/git-auth/start', undefined, {remote, write: true}]),
        ...['GET', 'DELETE'].map(method => [method, '/v1/git-auth/session', 'Bearer ' + ticket, null])
    ]);
    const requestCount = requests.length;
    assert.deepEqual(await Promise.all(files.map(file => readFile(file))), before);
    assert.deepEqual(failures, []);

    // Owner browser tests cover method form gating. Keep preload selection, argument binding and retries here.
    const desktop = await context.newPage();
    await installDesktopFixture(desktop);
    await desktop.goto(editor + '&desktopAuthFixture=1');
    await desktop.waitForFunction(() => Boolean(window.vm?.runtime.getTargetForStage()), null, {timeout: 45000});
    const desktopCDP = await context.newCDPSession(desktop);
    for (const type of ['dragEnter', 'dragOver', 'drop'] as const) {
        await desktopCDP.send('Input.dispatchDragEvent', {type, x: 100, y: 100,
            data: {items: [], files: [folder], dragOperationsMask: 1}});
    }
    await desktop.waitForFunction(() => (window as any).gitConnectionFixture.directory?.kind === 'directory');
    await choose(desktop);
    // The first tab still has this folder open. The second one signs in on its own, since nobody pairs.
    await expect(desktop.getByText('This project is also open in another tab.')).toBeVisible({timeout: 20000});
    await lookAt(desktop, page);
    const desktopPanel = await showSettings(desktop);
    const methods = desktopPanel.getByRole('group', {name: 'Choose how to authenticate with GitHub'}).getByRole('button');
    const token = desktopPanel.getByRole('button', {name: 'Authenticate with an access token'});
    const desktopStatus = desktopPanel.locator('[data-git-connection-state]');
    await expect(methods).toHaveText(['Authenticate with an access token', 'Authenticate with the credentials saved in Git']);
    await methods.last().click();
    const helper = desktop.getByRole('dialog', {name: 'Authenticate with the credentials saved in Git'});
    await helper.getByRole('textbox', {name: 'GitHub account name'}).fill('desktop-account');
    await helper.getByRole('button', {name: 'Connect', exact: true}).click();
    await expect(desktopStatus).toHaveText('🔴 Disconnected');
    await expect(helper.getByRole('button', {name: 'Connect', exact: true})).toBeEnabled();
    await close(helper);
    await token.click();
    const pat = desktop.getByRole('dialog', {name: 'Authenticate with an access token'});
    await pat.getByRole('checkbox', {name: 'Save the token on this device'}).check();
    await pat.getByRole('button', {name: 'Connect', exact: true}).click();
    await expect(pat.getByRole('alert')).toContainText('Retry using the selected connection');
    await expect(desktopStatus).toHaveText('🔴 Disconnected');
    await pat.getByRole('button', {name: 'Connect', exact: true}).click();
    await expect(desktopPanel).toHaveCount(0);
    await showSettings(desktop);
    await expect(desktopStatus).toHaveText('🟢 Connected');
    await expect(methods).toHaveCount(0);
    await desktop.evaluate(() => {(window as any).gitConnectionFixture.helperAvailable = false;});
    await desktopPanel.getByRole('button', {name: 'Disconnect', exact: true}).click();
    await expect(desktopStatus).toHaveText('🔴 Disconnected');
    await close(desktopPanel);
    await showSettings(desktop);
    await expect(methods).toHaveText(['Authenticate with an access token']);
    assert.deepEqual(await desktop.evaluate(() => (window as any).gitConnectionFixture.calls), [
        ['helper', remote, 'desktop-account'], ['pat', remote, true], ['disconnect'], ['pat', remote, true],
        ['authorize', remote, true, undefined], ['disconnect']
    ]);
    assert.deepEqual(await Promise.all(files.map(file => readFile(file))), before);

    const web = await context.newPage();
    await web.goto(editor);
    await web.waitForFunction(() => Boolean(window.vm?.runtime.getTargetForStage()), null, {timeout: 45000});
    const webPanel = await showPreferences(web);
    await expect(webPanel.getByRole('combobox').locator('option[value="cloudflare"]')).toHaveCount(1);
    await expect(webPanel.getByRole('combobox').locator('option[value="desktop"]')).toHaveCount(0);
    const unsupported = await context.newPage();
    await unsupported.addInitScript(() => Object.defineProperty(window, 'showDirectoryPicker', {value: undefined}));
    await unsupported.goto(editor);
    await unsupported.waitForFunction(() => Boolean(window.vm?.runtime.getTargetForStage()), null, {timeout: 45000});
    await unsupported.getByText('File', {exact: true}).click();
    await expect(unsupported.getByText('Choose Repository…', {exact: true})).toHaveCount(0);
    await expect(unsupported.locator('.twgit-branch-button')).toHaveCount(0);
    await expect(await showPreferences(unsupported)).toBeVisible();
    await unsupported.goto(editor + '&twPlusLocalGit=0');
    await unsupported.getByLabel('TurboWarp Plus project information', {exact: true}).first().click();
    await expect(unsupported.getByRole('button', {name: 'GitHub Connection Settings…'})).toHaveCount(0);
    assert.equal(requests.length, requestCount);
});
