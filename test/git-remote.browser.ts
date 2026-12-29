import {test} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {readFile, writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium, expect} from '@playwright/test';
import {verifyWebEditor} from '../scripts/site/editor-revision.ts';
import {writeNativeGitProject} from './fixtures/git-native-project.ts';

const prefix = '/turbowarp-plus-editor/';
const mime = new Map([['.html', 'text/html'], ['.js', 'text/javascript'], ['.css', 'text/css'],
    ['.json', 'application/json'], ['.svg', 'image/svg+xml'], ['.png', 'image/png'], ['.wasm', 'application/wasm']]);
const writeBearer = 'w'.repeat(43);
const readBearer = 'r'.repeat(43);

test('Git panel fetches, fast-forwards and pushes with scoped authorization', {timeout: 120000}, async t => {
    const build = process.env.E2E_PROJECT_FOLDER_BUILD;
    const fixtureFile = process.env.E2E_GIT_HTTP_FIXTURE;
    assert.ok(build && path.isAbsolute(build), 'Set E2E_PROJECT_FOLDER_BUILD to the built Editor directory');
    assert.ok(fixtureFile && path.isAbsolute(fixtureFile), 'Set E2E_GIT_HTTP_FIXTURE to the Git Smart HTTP test fixture module');
    await verifyWebEditor(build);
    const {startFixture, git, commit} = await import(pathToFileURL(fixtureFile).href);
    const fixture = await startFixture(t);
    const {client, seed, bare} = fixture;
    const {filename: seedProjectSource, project} = await writeNativeGitProject(seed);
    git(seed, 'add', '.');
    const fixtureCommit = commit(seed, 'Add Editor project fixture');
    git(seed, 'push', bare, 'main');
    git(client, 'fetch', bare, 'main');
    git(client, 'merge', '--ff-only', 'FETCH_HEAD');
    git(client, 'update-ref', 'refs/remotes/origin/main', fixtureCommit);
    const source = path.join(client, 'project.txt');
    const config = path.join(client, '.git/config');
    const initial = git(client, 'rev-parse', 'HEAD');
    const configBefore = await readFile(config);

    const server = createServer(async (req, res) => {
        try {
            const url = new URL(req.url ?? '/', 'http://127.0.0.1');
            if (!url.pathname.startsWith(prefix)) {res.writeHead(404).end(); return;}
            const file = path.resolve(build, decodeURIComponent(url.pathname.slice(prefix.length)));
            if (!file.startsWith(build + path.sep)) {res.writeHead(404).end(); return;}
            const data = await readFile(file);
            res.writeHead(200, {'Content-Type': mime.get(path.extname(file)) ?? 'application/octet-stream'}).end(data);
        } catch {res.writeHead(404).end();}
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => new Promise<void>(resolve => {server.close(() => resolve()); server.closeAllConnections();}));
    const address = server.address();
    assert.ok(address && typeof address === 'object');
    const origin = 'http://127.0.0.1:' + address.port;
    fixture.origins.add(origin);
    fixture.sessions.set(writeBearer, {mode: 'desktop', write: true});
    fixture.sessions.set(readBearer, {mode: 'desktop', write: false});

    const args = ['--enable-experimental-web-platform-features', '--enable-unsafe-swiftshader'];
    if (process.platform === 'darwin') args.push('--single-process', '--no-zygote', '--disable-crash-reporter');
    const browser = await chromium.launch({headless: true, args});
    t.after(() => browser.close());
    t.diagnostic('Chromium ' + browser.version());
    const context = await browser.newContext({viewport: {width: 1280, height: 920}});
    const page = await context.newPage();
    let browserPushes = 0;
    page.on('request', request => {
        if (request.method() === 'POST' && request.url().endsWith('/git-receive-pack')) browserPushes++;
    });
    await page.context().route('**/*', route => [origin, fixture.origin].includes(new URL(route.request().url()).origin) ?
        route.continue() : route.abort());
    await page.context().addInitScript(({proxyOrigin, writeBearer, readBearer}) => {
        const view = window as any;
        let directory: FileSystemHandle | undefined;
        let write = false;
        const session = () => ({connection: {mode: 'desktop', proxyOrigin},
            account: {id: 1, login: 'fixture'}, bearer: write ? writeBearer : readBearer, expiresAt: Date.now() + 60_000});
        let connected = false;
        view.EditorPreload = {externalYaml: {async open() {return null;}}, localGit: null, localGitAuth: {
            async getAuthMethods(remote?: string) {
                return remote ? ['fine-grained-pat', 'git-credential-helper'] : ['fine-grained-pat'];
            },
            async connectPersonalAccessToken(_url: string, remember: boolean) {
                if (remember) throw new Error('Unexpected request to save the token');
                connected = true;
                return {status: 'connected'};
            },
            async connectGitCredential(_url: string, login: string) {
                if (login !== 'fixture') throw new Error('Unexpected GitHub account');
                connected = true;
                return {status: 'connected'};
            },
            async authorizeRepository(_url: string, granted: boolean) {
                if (!connected) return null;
                write = granted;
                return session();
            },
            async getSession() {return connected ? session() : null;},
            async disconnect() {write = connected = false;}
        }};
        for (const type of ['dragenter', 'dragover', 'drop']) window.addEventListener(type, async event => {
            event.preventDefault();
            event.stopImmediatePropagation();
            if (type === 'drop') {
                const item = (event as DragEvent).dataTransfer!.items[0] as DataTransferItem & {
                    getAsFileSystemHandle(): Promise<FileSystemHandle>;
                };
                directory = await item.getAsFileSystemHandle();
                view.gitDirectoryReady = directory?.kind === 'directory';
            }
        }, {capture: true});
        view.showDirectoryPicker = async () => directory;
    }, {proxyOrigin: fixture.origin, writeBearer, readBearer});
    await page.goto(origin + prefix + 'editor.html?lang=en&twPlusStandardLayout=1');
    await page.waitForFunction(() => Boolean(window.vm?.runtime.getTargetForStage()), null, {timeout: 45000});
    const cdp = await page.context().newCDPSession(page);
    for (const type of ['dragEnter', 'dragOver', 'drop'] as const) await cdp.send('Input.dispatchDragEvent', {
        type, x: 100, y: 100, data: {items: [], files: [client], dragOperationsMask: 1}
    });
    await page.waitForFunction(() => (window as any).gitDirectoryReady);
    // Opening the actual project folder connects its repository before opening the full Git panel.
    await page.getByText('File', {exact: true}).click();
    await page.getByRole('button', {name: 'Open from Another Location', exact: true}).click();
    await page.getByRole('button', {name: 'Open Folder…', exact: true}).click();
    await page.getByRole('button', {name: 'Branch: main', exact: true}).click({timeout: 8000});
    await page.keyboard.press('Escape');
    // The bound repository has its own tab, so the branch menu offers no command to open it.
    await page.getByRole('tab', {name: 'Local Git', exact: true}).click();
    const panel = page.locator('.twgit-panel-tab');
    const button = (name: string) => panel.getByRole('button', {name, exact: true});
    const receive = panel.locator('.twgit-timeline-remote');
    const fetchName = 'Get latest information (fetch)', pullName = 'Apply incoming changes (pull)', pushName = 'Send to GitHub (push)';
    // Fetching is possible whenever the panel is connected and idle.
    const idle = () => expect(receive.getByRole('button', {name: fetchName, exact: true})).toBeEnabled();
    const runRemote = async (name: string) => {
        await (name === pushName ? button(name) : receive.getByRole('button', {name, exact: true})).click();
        if (name === pushName) await page.getByRole('dialog', {name: 'Send to GitHub', exact: true})
            .getByRole('button', {name: 'Send (push)', exact: true}).click();
        await idle();
    };
    const settings = page.getByRole('dialog', {name: 'Repository GitHub connection'});
    const status = settings.locator('[data-git-connection-state]');
    const settingsButton = (name: string) => settings.getByRole('button', {name, exact: true});
    const openSettings = () => panel.locator('.twgit-repository-heading')
        .getByRole('button', {name: 'Connect to GitHub…', exact: true}).click();
    const closeSettings = () => settingsButton('Close').click();
    const checkConnected = async () => {
        // The settings close by themselves once the repository is connected.
        await expect(settings).toHaveCount(0);
        await openSettings();
        await expect(status).toHaveText('🟢 Connected');
        await closeSettings();
    };
    const notice = panel.getByText('The GitHub operation finished.', {exact: true});
    await expect(page.locator('.twgit-branch-button')).toHaveAttribute('data-git-branch', /./u);
    await button('Send to GitHub').click();
    await button('History').click();
    // A commit of the timeline is named by its subject, then its author, date and state.
    await expect(panel.getByRole('button', {name: /^initial, /})).toBeVisible();
    const upstream = receive.locator('[data-git-upstream]');
    await openSettings();
    const signIn = async (method: 'fine-grained-pat' | 'git-credential-helper') => {
        const title = method === 'fine-grained-pat' ? 'Authenticate with an access token' :
            'Authenticate with the credentials saved in Git';
        await settingsButton(title).click();
        const auth = page.getByRole('dialog', {name: title, exact: true});
        if (method === 'git-credential-helper') await auth.getByRole('textbox', {name: 'GitHub account name'}).fill('fixture');
        await auth.getByRole('button', {name: 'Connect', exact: true}).click();
    };
    await signIn('fine-grained-pat');
    await checkConnected();
    // Nothing to send yet.
    await expect(button(pushName)).toBeDisabled();
    const spriteX = () => page.evaluate(() => window.vm?.runtime.targets
        .find(target => target.sprite?.name === 'Sprite')?.x);
    await expect.poll(spriteX).toBe(0);
    const incomingX = 37;
    (project.targets[1] as {x: number}).x = incomingX;
    await writeFile(seedProjectSource, JSON.stringify(project, null, 2) + '\n');
    git(seed, 'add', seedProjectSource);
    await writeFile(path.join(seed, 'project.txt'), 'browser incoming\n');
    const incoming = commit(seed, 'browser incoming');
    git(seed, 'push', bare, 'main');
    await expect(upstream).toHaveAttribute('data-git-upstream', 'same');
    await runRemote(fetchName);
    await expect(notice).toBeVisible();
    // The status compares local refs only, so it changes with the fetch and not before.
    await expect(upstream).toHaveAttribute('data-git-upstream', 'behind');
    assert.equal(git(client, 'rev-parse', 'refs/remotes/origin/main'), incoming);
    assert.equal(git(client, 'rev-parse', 'HEAD'), initial);
    assert.equal(await readFile(source, 'utf8'), 'initial\n');
    assert.equal(await spriteX(), 0);

    const editorDirty = (changed: boolean) => page.evaluate(changed => (window as any).ReduxStore.dispatch({
        type: 'scratch-gui/project-changed/SET_PROJECT_CHANGED', changed
    }), changed);
    // The Git owner covers dirty disk files; the Editor must also reject unsaved VM changes.
    await editorDirty(true);
    const priorRequests = fixture.upstream.length;
    await runRemote(pullName);
    await expect(panel.getByRole('alert')).toContainText('before getting changes from GitHub');
    assert.equal(fixture.upstream.length, priorRequests);
    await editorDirty(false);
    await runRemote(pullName);
    // Check the pulled files before explicitly reloading them into the running Editor.
    await expect.poll(() => git(client, 'rev-parse', 'HEAD')).toBe(incoming);
    await expect.poll(() => readFile(source, 'utf8')).toBe('browser incoming\n');
    const reloadProject = panel.getByRole('button', {name: 'Reload Project', exact: true});
    await expect(reloadProject).toBeVisible();
    await reloadProject.click();
    await expect.poll(spriteX).toBe(incomingX);

    await openSettings();
    await settingsButton('Disconnect').click();
    await expect(status).toHaveText('🔴 Disconnected');
    await closeSettings();
    await writeFile(source, 'browser outgoing\n');
    const outgoing = commit(client, 'browser outgoing');
    await button('Refresh local status').click();
    await expect(panel.locator('.twgit-workflow [aria-current="step"]')).toContainText('Send to GitHub');
    // Sending without a connection asks to sign in, then goes on with the push that was asked for.
    await button(pushName).click();
    await expect(settings).toContainText('Sign in to GitHub to continue.');
    await signIn('git-credential-helper');
    await expect(settings).toHaveCount(0);
    await page.getByRole('dialog', {name: 'Send to GitHub', exact: true}).getByRole('button', {name: 'Send (push)', exact: true}).click();
    await expect(notice).toBeVisible();
    assert.equal(git(bare, 'rev-parse', 'main'), outgoing);
    assert.equal(git(bare, 'show', 'main:project.txt'), 'browser outgoing');
    await writeFile(source, 'browser uncertain\n');
    const uncertain = commit(client, 'browser uncertain');
    fixture.dropPush = 'after-headers';
    const pushes = () => fixture.upstream.filter(request => request.method === 'POST' &&
        request.path.endsWith('/git-receive-pack')).length;
    const previousPushes = pushes();
    await runRemote(pushName);
    await expect(panel.getByRole('alert')).toContainText('unknown whether GitHub received');
    assert.equal(pushes(), previousPushes + 1);
    assert.equal(git(bare, 'rev-parse', 'main'), uncertain);
    // The outcome is unknown, so sending again waits for a fetch.
    await expect(button(pushName)).toBeDisabled();
    assert.equal(pushes(), previousPushes + 1);
    fixture.dropPush = false;
    await runRemote(fetchName);
    await expect(notice).toBeVisible();
    assert.equal(git(client, 'rev-parse', 'refs/remotes/origin/main'), uncertain);

    await writeFile(source, 'browser disconnected before headers\n');
    const dropped = commit(client, 'browser disconnected before headers');
    fixture.dropPush = true;
    const beforeDrop = pushes();
    const beforeBrowser = browserPushes;
    const beforeReceived = fixture.requests.length;
    const duplicateResponse = page.waitForResponse(response =>
        response.url().startsWith(fixture.origin) && response.url().endsWith('/git-receive-pack') &&
        response.status() === 409);
    await runRemote(pushName);
    // The fixture answers a replayed receive-pack with 409 only for PUSH_DUPLICATE. Its body is read by the
    // page, so Playwright cannot always fetch it again.
    await duplicateResponse;
    await expect(panel.getByRole('alert')).toContainText('unknown whether GitHub received');
    assert.equal(browserPushes, beforeBrowser + 1);
    assert.equal(git(bare, 'rev-parse', 'main'), dropped);
    const replays = fixture.requests.slice(beforeReceived).filter(request => request.method === 'POST' &&
        request.url.endsWith('/git-receive-pack'));
    assert.equal(replays.length, 2);
    assert.equal(replays[0].headers['git-push-id'], replays[1].headers['git-push-id']);
    assert.equal(pushes(), beforeDrop + 1);
    t.diagnostic('Desktop: two receive-pack requests, one upstream');
    fixture.dropPush = false;

    const oauthState = 's'.repeat(43);
    const cloudTicket = oauthState + '.' + 't'.repeat(43);
    const cloudBearer = oauthState + '.' + 'c'.repeat(43);
    const cloudProxy = 'https://proxy.git.test';
    const cloudAuth: {method: string; write?: boolean}[] = [];
    let replayCloudPush = false;
    // Route the two HTTPS endpoints through the local fixture. The Desktop path above uses real CORS.
    fixture.sessions.set(cloudBearer, {mode: 'desktop', write: true});
    await page.route('https://bff.git.test/v1/git-auth/**', async route => {
        const request = route.request();
        const headers = {'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET,POST,DELETE',
            'Access-Control-Allow-Headers': 'Authorization,Content-Type'};
        if (request.method() === 'OPTIONS') return route.fulfill({status: 204, headers});
        if (request.method() === 'POST') {
            cloudAuth.push({method: 'POST', write: request.postDataJSON().write});
            return route.fulfill({headers, json: {ticket: cloudTicket,
                authorizationUrl: 'https://github.com/login/oauth/authorize?state=' + oauthState}});
        }
        assert.equal((await request.allHeaders()).authorization, 'Bearer ' + cloudTicket);
        cloudAuth.push({method: request.method()});
        return route.fulfill({headers, json: {connection: {mode: 'cloudflare', proxyOrigin: cloudProxy},
            account: {id: 2, login: 'cloud-fixture'}, bearer: cloudBearer, expiresAt: Date.now() + 60_000}});
    });
    await page.route(cloudProxy + '/v1/git/**', async route => {
        const request = route.request();
        const url = new URL(request.url());
        const headers = await request.allHeaders();
        delete headers.host;
        delete headers['content-length'];
        const forward = () => route.fetch({url: fixture.origin + url.pathname + url.search,
            headers: {...headers, origin}, maxRedirects: 0});
        const response = await forward();
        if (replayCloudPush && request.method() === 'POST' && url.pathname.endsWith('/git-receive-pack')) {
            replayCloudPush = false;
            assert.equal(response.status(), 200);
            const duplicate = await forward();
            assert.equal(duplicate.status(), 409);
            assert.equal((await duplicate.json()).code, 'PUSH_DUPLICATE');
            return route.fulfill({response: duplicate});
        }
        return route.fulfill({response});
    });
    const preferencesPage = await page.context().newPage();
    await preferencesPage.goto(origin + prefix + 'editor.html?lang=en&twPlusStandardLayout=1');
    const history = preferencesPage.getByRole('toolbar', {name: 'Drawer views', exact: true})
        .getByRole('button', {name: 'Git history', exact: true});
    if (await history.getAttribute('aria-pressed') !== 'true') await history.click();
    await preferencesPage.getByRole('button', {name: 'Connection Mode…', exact: true}).click();
    const preferences = preferencesPage.getByRole('dialog', {name: 'GitHub connection settings'});
    await preferences.getByRole('combobox', {name: 'Default connection mode'}).selectOption('cloudflare');
    await preferences.getByRole('button', {name: 'Close', exact: true}).click();
    await preferencesPage.close();
    await openSettings();
    await settingsButton('Disconnect').click();
    await expect(status).toHaveText('🔴 Disconnected');
    const authorization = page.context().waitForEvent('page');
    await settingsButton('Connect to GitHub').click();
    // The authorization page opens in its own tab, and the settings notice the approval by themselves.
    await (await authorization).close();
    await checkConnected();
    assert.deepEqual(cloudAuth[0], {method: 'POST', write: true});
    await runRemote(fetchName);
    await expect(notice).toBeVisible();
    git(seed, 'pull', '--ff-only', bare, 'main');
    await writeFile(path.join(seed, 'project.txt'), 'cloud incoming\n');
    const cloudIncoming = commit(seed, 'cloud incoming');
    git(seed, 'push', bare, 'main');
    await runRemote(fetchName);
    await runRemote(pullName);
    await expect.poll(() => git(client, 'rev-parse', 'HEAD')).toBe(cloudIncoming);
    await expect.poll(() => readFile(source, 'utf8')).toBe('cloud incoming\n');
    await writeFile(source, 'cloud outgoing\n');
    const cloudOutgoing = commit(client, 'cloud outgoing');
    await runRemote(pushName);
    await expect(notice).toBeVisible();
    assert.equal(git(bare, 'rev-parse', 'main'), cloudOutgoing);
    await writeFile(source, 'cloud replay\n');
    const cloudReplayed = commit(client, 'cloud replay');
    const beforeCloudReplay = pushes();
    replayCloudPush = true;
    await runRemote(pushName);
    await expect(panel.getByRole('alert')).toContainText('unknown whether GitHub received');
    assert.equal(pushes(), beforeCloudReplay + 1);
    assert.equal(git(bare, 'rev-parse', 'main'), cloudReplayed);
    await expect(button(pushName)).toBeDisabled();
    assert.equal(pushes(), beforeCloudReplay + 1);
    await runRemote(fetchName);
    await expect(notice).toBeVisible();
    assert.equal(git(client, 'rev-parse', 'refs/remotes/origin/main'), cloudReplayed);
    t.diagnostic('Cloudflare: duplicate mapped to unknown, fetch reconciled the ref');

    git(seed, 'pull', '--ff-only', bare, 'main');
    await writeFile(path.join(seed, 'project.txt'), 'remote diverged\n');
    const remoteDiverged = commit(seed, 'remote diverged');
    git(seed, 'push', bare, 'main');
    await writeFile(source, 'local diverged\n');
    const diverged = commit(client, 'local diverged');
    const index = await readFile(path.join(client, '.git/index'));
    await runRemote(fetchName);
    await expect.poll(() => git(client, 'rev-parse', 'refs/remotes/origin/main')).toBe(remoteDiverged);
    await expect(upstream).toHaveAttribute('data-git-upstream', 'diverged');
    await expect(receive.locator('[data-send-count="ahead"] dd')).toHaveText('1 commits');
    await expect(receive.locator('[data-send-count="behind"] dd')).toHaveText('1 commits');
    await receive.getByRole('button', {name: pullName, exact: true}).click();
    const mergePlan = page.getByRole('dialog', {name: 'Merge plans', exact: true});
    await expect(mergePlan).toBeVisible();
    await expect(mergePlan.getByRole('button', {name: 'Create candidate', exact: true})).toBeVisible();
    assert.equal(git(client, 'rev-parse', 'HEAD'), diverged);
    assert.equal(await readFile(source, 'utf8'), 'local diverged\n');
    assert.deepEqual(await readFile(path.join(client, '.git/index')), index);
    assert.deepEqual(await readFile(config), configBefore);
});

test('the web build opens and fetches a public project without GitHub sign-in', {timeout: 90000}, async t => {
    const build = process.env.E2E_PROJECT_FOLDER_BUILD;
    const fixtureFile = process.env.E2E_GIT_HTTP_FIXTURE;
    assert.ok(build && path.isAbsolute(build) && fixtureFile && path.isAbsolute(fixtureFile));
    await verifyWebEditor(build);
    const {startFixture, git, commit, remote} = await import(pathToFileURL(fixtureFile).href);
    const {seed, bare, origin: relay, origins} = await startFixture(t);
    await writeNativeGitProject(seed);
    git(seed, 'add', '.');
    commit(seed, 'Web project');
    git(seed, 'push', bare, 'main');
    const origin = 'http://localhost:41015';
    origins.add(origin);
    const browser = await chromium.launch({headless: true, args: ['--enable-unsafe-swiftshader']});
    t.after(() => browser.close());
    const context = await browser.newContext({viewport: {width: 1440, height: 960}});
    const requests: string[] = [];
    const unexpected: string[] = [];
    const signIns: unknown[] = [];
    await context.route('**/*', async route => {
        const request = route.request();
        const url = new URL(request.url());
        if (url.origin === origin && url.pathname.startsWith(prefix)) {
            const file = path.resolve(build, decodeURIComponent(url.pathname.slice(prefix.length)));
            if (!file.startsWith(build + path.sep)) return route.abort();
            const body = await readFile(file).catch(() => null);
            return body ? route.fulfill({body, contentType: mime.get(path.extname(file))}) : route.fulfill({status: 404});
        }
        if (url.pathname === '/v1/git-auth/start' && request.method() === 'POST') {
            signIns.push(request.postDataJSON());
            return route.fulfill({status: 403, headers: {'Access-Control-Allow-Origin': origin}});
        }
        if (!url.pathname.startsWith('/v1/git-public/fixture/work.git/') || !url.href.endsWith('git-upload-pack')) {
            if (url.pathname.startsWith('/v1/') || url.hostname === 'github.com') unexpected.push(url.pathname);
            return route.abort();
        }
        assert.equal(request.headers().authorization, undefined);
        assert.equal(request.headers().cookie, undefined);
        requests.push(request.method());
        const data = request.postDataBuffer();
        // Only the loopback fixture requires this stand-in credential.
        const response = await fetch(relay + url.pathname.replace('/git-public/', '/git/') + url.search, {
            method: request.method(), body: data ? new Uint8Array(data) : undefined,
            headers: {origin, authorization: 'Bearer fixture-read', 'content-type': request.headers()['content-type'] || ''}
        });
        return route.fulfill({status: response.status, contentType: response.headers.get('content-type')!,
            body: Buffer.from(await response.arrayBuffer())});
    });
    const start = await context.newPage();
    await start.goto(origin + prefix + 'editor.html?lang=ja&twPlusStandardLayout=1');
    await start.waitForFunction(() => Boolean(window.vm?.runtime.getTargetForStage()));
    const button = (name: string) => start.getByRole('button', {name, exact: true});
    await start.getByText('ファイル', {exact: true}).click();
    await button('別の場所から開く').click();
    const opened = context.waitForEvent('page');
    await button('Git のリモートリポジトリを開く…').click();
    const page = await opened;
    page.setDefaultTimeout(12000);
    const dialog = page.getByRole('dialog', {name: 'Git のリモートリポジトリを開く'});
    await dialog.getByRole('textbox').fill(remote);
    await dialog.getByRole('radio', {name: 'ブラウザー内'}).check();
    await dialog.getByRole('button', {name: '開く', exact: true}).click();
    await page.getByRole('tab', {name: 'ローカル Git', exact: true}).click({timeout: 20000});
    const panel = page.locator('.twgit-panel-tab');
    await panel.getByRole('button', {name: 'GitHubへ送る', exact: true}).click();
    await expect(panel.getByRole('button', {name: 'GitHubへ送る（push）'})).toBeDisabled();
    assert.deepEqual(requests, ['GET', 'POST']);
    await writeFile(path.join(seed, 'project.txt'), 'next version\n');
    commit(seed, 'Public update');
    git(seed, 'push', bare, 'main');
    await panel.getByRole('button', {name: '履歴', exact: true}).click();
    await panel.getByRole('button', {name: '最新情報を取得（fetch）'}).click();
    await expect(panel).toContainText(/取り込み可能\s*1\s*件/);
    assert.deepEqual(requests, ['GET', 'POST', 'GET', 'POST']);
    assert.deepEqual(unexpected, []);
    assert.equal(context.pages().length, 2);
    assert.deepEqual(signIns, []);

    // Stop at the authorization boundary. Sending a project must not request review submission.
    await panel.getByLabel('送信先と実行').getByRole('button', {name: 'GitHub に接続…'}).click();
    const settings = page.getByRole('dialog', {name: 'リポジトリの GitHub 接続'});
    await settings.getByRole('button', {name: 'GitHub に接続', exact: true}).click();
    await expect.poll(() => signIns).toEqual([{remote, write: true}]);
});
