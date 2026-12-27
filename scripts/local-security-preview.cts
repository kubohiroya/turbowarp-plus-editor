const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const http: typeof import('node:http') = require('node:http');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {createRequire} = require('node:module');
const {setTimeout: delay} = require('node:timers/promises');

const hostRoot = path.resolve(__dirname, '..');
const repo = process.env.E2E_GUI_ROOT || path.join(hostRoot, '.host', 'scratch-gui');
const guiRequire = createRequire(path.join(repo, 'package.json'));
const storage = path.join(hostRoot, '.local-preview', 'security');
const fixturePath = 'local-security-preview';
const required = [
    'editor.html', 'stage-popout.html', 'backpack-popout.html', 'dockview-popout.html',
    'git-project-preview.html', 'js/iframe-extension-worker.js',
    `${fixturePath}/extension-security-preview.sb3`,
    `${fixturePath}/previewbanner.js`, `${fixturePath}/previewgithub.js`,
    `${fixturePath}/previewcommon.js`, `${fixturePath}/extension-banner.png`
];
// A synchronously imported iframe worker is carried by the editor's initial chunks instead of a lazy chunk.
const requiredFiles = manifest => required.map(name => name === 'js/iframe-extension-worker.js' ?
    manifest.iframeWorkerAsset || name : name);
const digest = data => crypto.createHash('sha256').update(data).digest('hex');
const contentTypes = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
    '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml',
    '.png': 'image/png', '.jpg': 'image/jpeg', '.gif': 'image/gif',
    '.wasm': 'application/wasm', '.woff2': 'font/woff2'
};

async function createFixture (directory, port) {
    const JSZip = require('@turbowarp/jszip');
    const target = path.join(directory, fixturePath);
    await fs.mkdir(target, {recursive: true});
    await fs.copyFile(path.join(repo, 'src/lib/libraries/extensions/music/music.png'),
        path.join(target, 'extension-banner.png'));
    const extensions = [
        ['previewbanner', 'バナー表示の確認', '// Banner: /local-security-preview/extension-banner.png'],
        ['previewgithub', 'GitHubプレビューの確認',
            '// Repository: https://github.com/kubohiroya/turbowarp-extension-security-dialog'],
        ['previewcommon', '共通バナーの確認', '']
    ];
    for (const [id, name, metadata] of extensions) {
        const source = `// Name: ${name}\n// Author: ローカル確認用サンプル\n// Version: 1.0.0\n${metadata}\n` +
            `(function (Scratch) {\n    Scratch.extensions.register({\n` +
            `        getInfo () { return {id: ${JSON.stringify(id)}, name: ${JSON.stringify(name)},\n` +
            `            blocks: [{opcode: 'getValue', blockType: Scratch.BlockType.REPORTER, text: ${JSON.stringify(name)}}]}; },\n` +
            `        getValue () { return ${JSON.stringify(name)}; }\n    });\n})(Scratch);\n`;
        await fs.writeFile(path.join(target, `${id}.js`), source);
    }
    const zip = new JSZip();
    const makeTarget = async (isStage, filename) => {
        const data = await fs.readFile(path.join(repo, 'src/lib/default-project', filename));
        const assetId = crypto.createHash('md5').update(data).digest('hex');
        zip.file(`${assetId}.svg`, data);
        return {
            isStage, name: isStage ? 'Stage' : 'スプライト1', variables: {}, lists: {},
            broadcasts: {}, blocks: {}, comments: {}, currentCostume: 0,
            costumes: [{assetId, name: 'costume1', md5ext: `${assetId}.svg`, dataFormat: 'svg',
                rotationCenterX: isStage ? 240 : 31, rotationCenterY: isStage ? 180 : 59}],
            sounds: [], volume: 100, layerOrder: isStage ? 0 : 1,
            ...(isStage ? {} : {visible: true, x: 0, y: 0, size: 100, direction: 90,
                draggable: false, rotationStyle: 'all around'})
        };
    };
    const targets = [await makeTarget(true, 'cd21514d0531fdffb22204e0ec5ed84a.svg'),
        await makeTarget(false, 'dango-cat.svg')];
    const extensionURLs = {};
    extensions.forEach(([id], index) => {
        extensionURLs[id] = `http://127.0.0.1:${port}/${fixturePath}/${id}.js`;
        targets[1].blocks[`preview-${id}`] = {
            opcode: `${id}_getValue`, next: null, parent: null, inputs: {}, fields: {},
            shadow: false, topLevel: true, x: 40, y: 40 + (index * 80)
        };
    });
    zip.file('project.json', JSON.stringify({targets, monitors: [], extensions: extensions.map(([id]) => id),
        extensionURLs, meta: {semver: '3.0.0', vm: '0.2.0', agent: 'local-security-preview'}}));
    await fs.writeFile(path.join(target, 'extension-security-preview.sb3'),
        await zip.generateAsync({type: 'nodebuffer', compression: 'DEFLATE'}));
}

interface PreviewManifest {
    version: number;
    port: number;
    createdAt: string;
    files: Record<string, string>;
    iframeWorkerAsset?: string;
    securityPreview?: Record<string, unknown>;
    projectOpenTabsPreview?: Record<string, unknown>;
    guidePreview?: Record<string, unknown>;
    commit?: string;
    dirty?: boolean;
    hostCommit?: string;
    hostDirty?: boolean;
}
type PreviewChunk = {files: Iterable<string>};
type PreviewModule = {resource?: string; chunksIterable: Iterable<PreviewChunk>};
interface PreviewStats {
    hasWarnings(): boolean;
    toString(options: {all: boolean; warnings?: boolean}): string;
    compilation: {
        // Webpack 5 keeps sets where webpack 4 kept arrays, and a module's chunks in the chunk graph.
        modules: Iterable<PreviewModule>;
        entrypoints: Map<string, {chunks: Iterable<PreviewChunk>}>;
        chunkGraph?: {getModuleChunksIterable(module: PreviewModule): Iterable<PreviewChunk>};
    };
}
async function createManifest (directory: string, port: number): Promise<PreviewManifest> {
    const files = {};
    async function visit (relative) {
        for (const entry of await fs.readdir(path.join(directory, relative), {withFileTypes: true})) {
            const name = path.posix.join(relative, entry.name);
            if (entry.isDirectory()) await visit(name);
            else if (entry.isFile()) files[name] = digest(await fs.readFile(path.join(directory, name)));
            else throw new Error(`通常ファイルではありません: ${name}`);
        }
    }
    await visit('');
    return {version: 1, port, createdAt: new Date().toISOString(), files};
}

async function validateSnapshot (directory, manifest) {
    if (manifest.version !== 1 || !manifest.files) throw new Error('配信マニフェストが不正です。再ビルドしてください。');
    for (const name of requiredFiles(manifest)) {
        if (!manifest.files[name]) throw new Error(`必要なファイルがありません: ${name}`);
    }
    for (const [name, hash] of Object.entries(manifest.files)) {
        if (name.includes('\\') || path.isAbsolute(name) || name.split('/').includes('..')) {
            throw new Error(`配信パスが不正です: ${name}`);
        }
        const filename = path.join(directory, name);
        const stat = await fs.lstat(filename);
        if (!stat.isFile() || digest(await fs.readFile(filename)) !== hash) {
            throw new Error(`ファイルがビルド時と一致しません: ${name}。再ビルドしてください。`);
        }
    }
}

async function buildSnapshot (port) {
    // A new output directory keeps an already running editor's lazy chunks intact.
    const id = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    const directory = path.join(storage, id);
    await fs.mkdir(directory, {recursive: true});
    Object.assign(process.env, {NODE_ENV: 'development', CI: '1', ROOT: '', STATIC_PATH: '/static',
        ENABLE_SERVICE_WORKER: '', BUILD_MODE: ''});
    process.chdir(repo);
    const webpack = guiRequire('webpack');
    process.env.E2E_GUI_ROOT = repo;
    const config = require('./site/webpack.config.cts');
    // A local package is opt-in here; published site builds keep their pinned dependency.
    const securityRoot = process.env.TW_PLUS_SECURITY_PREVIEW_ROOT;
    let securityPreview;
    if (securityRoot) {
        if (!path.isAbsolute(securityRoot)) throw new Error('TW_PLUS_SECURITY_PREVIEW_ROOTは絶対パスで指定してください。');
        const pkg = JSON.parse(await fs.readFile(path.join(securityRoot, 'package.json'), 'utf8'));
        if (pkg.name !== '@kubohiroya/turbowarp-extension-security-dialog') throw new Error('確認用パッケージが一致しません。');
        for (const [entry, value] of Object.entries(pkg.exports)) {
            const subpath = entry === '.' ? '' : entry.slice(1);
            const file = typeof value === 'string' ? value : (value as {import?: string}).import;
            if (!file) continue;
            const target = path.join(securityRoot, file);
            if (!(await fs.stat(target)).isFile()) throw new Error(`確認用ビルドがありません: ${target}`);
            config.resolve.alias[pkg.name + subpath + '$'] = target;
        }
        securityPreview = {root: securityRoot,
            ...JSON.parse(await fs.readFile(path.join(securityRoot, 'dist/build-info.json'), 'utf8'))};
    }
    const workbenchRoot = process.env.TW_PLUS_WORKBENCH_PREVIEW_ROOT;
    let projectOpenTabsPreview;
    if (workbenchRoot) {
        if (!path.isAbsolute(workbenchRoot)) throw new Error('TW_PLUS_WORKBENCH_PREVIEW_ROOTは絶対パスで指定してください。');
        const pkg = JSON.parse(await fs.readFile(path.join(workbenchRoot, 'package.json'), 'utf8'));
        if (pkg.name !== '@kubohiroya/turbowarp-plus-editor-workbench') throw new Error('確認用パッケージが一致しません。');
        const entry = path.join(workbenchRoot, 'dist/project-open-tabs.js');
        config.resolve.alias['@kubohiroya/turbowarp-plus-editor-workbench/project-open-tabs$'] = entry;
        config.resolve.alias['@kubohiroya/turbowarp-plus-editor-workbench/project-load-failure$'] = path.join(workbenchRoot, 'dist/project-load-failure.js');
        config.resolve.alias['@kubohiroya/turbowarp-plus-editor-workbench/project-dialogs$'] = path.join(workbenchRoot, 'dist/project-tools/dialog.js');
        config.module.rules.push({test: /\.js$/, include: path.join(workbenchRoot, 'dist'),
            loader: guiRequire.resolve('babel-loader'), options: {babelrc: false, configFile: false,
                presets: [[guiRequire.resolve('@babel/preset-env'), {targets: {chrome: '75'}}]]}});
        projectOpenTabsPreview = {root: workbenchRoot, entrySHA256: digest(await fs.readFile(entry)),
            entries: Object.fromEntries(await Promise.all(['project-open-tabs.js', 'project-load-failure.js', 'project-tools/dialog.js']
                .map(async name => [name, digest(await fs.readFile(path.join(workbenchRoot, 'dist', name)))]))),
            revision: execFileSync('git', ['rev-parse', 'HEAD'], {cwd: workbenchRoot, encoding: 'utf8'}).trim(),
            dirty: Boolean(execFileSync('git', ['status', '--porcelain'], {cwd: workbenchRoot, encoding: 'utf8'}).trim())};
    }
    const guideRoot = process.env.TW_PLUS_GUIDE_PREVIEW_ROOT;
    let guidePreview;
    if (guideRoot) {
        if (!path.isAbsolute(guideRoot)) throw new Error('TW_PLUS_GUIDE_PREVIEW_ROOT must be absolute');
        const pkg = JSON.parse(await fs.readFile(path.join(guideRoot, 'package.json'), 'utf8'));
        if (pkg.name !== '@kubohiroya/turbowarp-plus-editor-guide') throw new Error('Unexpected guide preview package');
        const entries = {};
        for (const [entry, value] of Object.entries(pkg.exports)) {
            const file = (value as {require?: string}).require;
            if (!file) continue;
            const target = path.join(guideRoot, file);
            entries[entry] = digest(await fs.readFile(target));
            config.resolve.alias[pkg.name + (entry === '.' ? '' : entry.slice(1)) + '$'] = target;
        }
        guidePreview = {root: guideRoot, entries,
            revision: execFileSync('git', ['rev-parse', 'HEAD'], {cwd: guideRoot, encoding: 'utf8'}).trim(),
            dirty: Boolean(execFileSync('git', ['status', '--porcelain'], {cwd: guideRoot, encoding: 'utf8'}).trim())};
    }
    // Keep the site's companion pages and entries so editor windows can complete their handshake.
    config.output.path = directory;
    console.log('エディターと全ワーカーを専用ディレクトリへビルドしています…');
    const stats = await new Promise<PreviewStats>((resolve, reject) => {
        webpack(config, (error, result) => {
            if (error) reject(error);
            else if (result.hasErrors()) reject(new Error(result.toString({all: false, errors: true})));
            else resolve(result);
        });
    });
    if (stats.hasWarnings()) console.warn(stats.toString({all: false, warnings: true}));
    await createFixture(directory, port);
    const lessonAssets = process.env.TW_PLUS_LESSONS_PREVIEW_DIR;
    if (lessonAssets) {
        if (!path.isAbsolute(lessonAssets)) throw new Error('TW_PLUS_LESSONS_PREVIEW_DIR must be absolute');
        await fs.cp(lessonAssets, path.join(directory, 'lessons'), {recursive: true});
    }
    const guideDocs = process.env.TW_PLUS_GUIDE_DOCS_PREVIEW_DIR;
    if (guideDocs) {
        if (!path.isAbsolute(guideDocs)) throw new Error('TW_PLUS_GUIDE_DOCS_PREVIEW_DIR must be absolute');
        await fs.cp(guideDocs, path.join(directory, 'features'), {recursive: true});
    }
    const guideWork = process.env.TW_PLUS_GUIDE_WORK_PREVIEW_DIR;
    if (guideWork) {
        if (!path.isAbsolute(guideWork)) throw new Error('TW_PLUS_GUIDE_WORK_PREVIEW_DIR must be absolute');
        await fs.cp(guideWork, path.join(directory, 'work'), {recursive: true});
    }
    const specialistRoot = process.env.TW_PLUS_SPECIALIST_PREVIEW_ROOT;
    if (specialistRoot) {
        if (!path.isAbsolute(specialistRoot)) throw new Error('TW_PLUS_SPECIALIST_PREVIEW_ROOT must be absolute');
        for (const entry of await fs.readdir(specialistRoot, {withFileTypes: true})) {
            if (!entry.isDirectory()) continue;
            const docs = path.join(specialistRoot, entry.name, 'docs');
            if (!await fs.stat(path.join(docs, 'talk-lessons/index.json')).catch(() => null)) continue;
            await fs.cp(docs, path.join(directory, 'specialists', entry.name), {recursive: true});
        }
    }
    const manifest = await createManifest(directory, port);
    const {modules, chunkGraph} = stats.compilation;
    const iframeWorker = [...modules].find(module => module.resource &&
        module.resource.endsWith('/extension-support/tw-iframe-extension-worker.js'));
    const editorChunks = new Set(stats.compilation.entrypoints.get('editor')?.chunks);
    const workerChunk = iframeWorker && [...chunkGraph ? chunkGraph.getModuleChunksIterable(iframeWorker) :
        iframeWorker.chunksIterable].find(chunk => editorChunks.has(chunk));
    const workerAsset = [...workerChunk?.files ?? []].find(name => name.endsWith('.js'));
    if (workerAsset) manifest.iframeWorkerAsset = workerAsset;
    if (securityPreview) manifest.securityPreview = securityPreview;
    if (projectOpenTabsPreview) manifest.projectOpenTabsPreview = projectOpenTabsPreview;
    if (guidePreview) manifest.guidePreview = guidePreview;
    manifest.commit = execFileSync('git', ['rev-parse', 'HEAD'], {cwd: repo, encoding: 'utf8'}).trim();
    manifest.dirty = Boolean(execFileSync('git', ['status', '--porcelain'], {cwd: repo, encoding: 'utf8'}).trim());
    manifest.hostCommit = execFileSync('git', ['rev-parse', 'HEAD'], {cwd: hostRoot, encoding: 'utf8'}).trim();
    manifest.hostDirty = Boolean(execFileSync('git', ['status', '--porcelain'], {cwd: hostRoot, encoding: 'utf8'}).trim());
    await validateSnapshot(directory, manifest);
    await fs.writeFile(path.join(directory, 'preview-manifest.json'), JSON.stringify(manifest, null, 2));
    // Only publish the pointer once the complete snapshot has passed validation.
    const pointer = path.join(storage, `current-${id}.json`);
    await fs.writeFile(pointer, JSON.stringify({id}));
    await fs.rename(pointer, path.join(storage, 'current.json'));
    console.log(`ビルド完了: ${directory}`);
    return {directory, manifest};
}

async function currentSnapshot (port) {
    const {id} = JSON.parse(await fs.readFile(path.join(storage, 'current.json'), 'utf8'));
    if (!/^\d+-[a-f0-9]+$/.test(id)) throw new Error('配信先が不正です。再ビルドしてください。');
    const directory = path.join(storage, id);
    const manifest = JSON.parse(await fs.readFile(path.join(directory, 'preview-manifest.json'), 'utf8'));
    if (manifest.port !== port) throw new Error(`このビルドはポート${manifest.port}用です。--port ${port}で再ビルドしてください。`);
    await validateSnapshot(directory, manifest);
    return {directory, manifest};
}

function createServer (directory, manifest) {
    return http.createServer(async (request, response) => {
        response.setHeader('Cache-Control', 'no-store');
        response.setHeader('X-Content-Type-Options', 'nosniff');
        try {
            let name = decodeURIComponent(new URL(request.url, 'http://localhost').pathname).slice(1) || 'editor.html';
            if (name.endsWith('/')) name += 'index.html';
            const listed = Object.prototype.hasOwnProperty.call(manifest.files, name);
            if (!listed && name !== 'preview-manifest.json') {
                response.writeHead(404).end('Not found');
                return;
            }
            if (request.method !== 'GET' && request.method !== 'HEAD') {
                response.writeHead(405, {Allow: 'GET, HEAD'}).end();
                return;
            }
            const data = await fs.readFile(path.join(directory, name));
            response.writeHead(200, {'Content-Type': contentTypes[path.extname(name)] || 'application/octet-stream',
                'Content-Length': data.length});
            response.end(request.method === 'HEAD' ? undefined : data);
        } catch (error) {
            response.writeHead(error.code === 'ENOENT' ? 404 : 500).end('File unavailable');
        }
    });
}

function listen (server: import('node:http').Server, port: number) {
    return new Promise<void>((resolve, reject) => {
        server.once('error', reject);
        server.listen({host: '127.0.0.1', port, backlog: 128}, () => {
            server.removeListener('error', reject);
            resolve();
        });
    });
}

function get (url: string) {
    return new Promise<{data: Buffer; headers: import('node:http').IncomingHttpHeaders}>((resolve, reject) => {
        const request = http.get(url, response => {
            const chunks = [];
            response.on('data', chunk => chunks.push(chunk));
            response.on('end', () => {
                if (response.statusCode !== 200) reject(new Error(`HTTP ${response.statusCode}: ${url}`));
                else resolve({data: Buffer.concat(chunks), headers: response.headers});
            });
            response.on('error', reject);
        });
        request.setTimeout(10000, () => request.destroy(new Error(`取得タイムアウト: ${url}`)));
        request.on('error', reject);
    });
}

async function checkHttp (port: number, expected?: PreviewManifest) {
    const base = `http://127.0.0.1:${port}/`;
    const manifest = JSON.parse((await get(`${base}preview-manifest.json`)).data.toString());
    if (manifest.version !== 1 || manifest.port !== port || !manifest.files) throw new Error('確認対象サーバーが一致しません。');
    if (expected && JSON.stringify(manifest) !== JSON.stringify(expected)) throw new Error('配信ビルドが一致しません。');
    const names = [...new Set([...requiredFiles(manifest), ...Object.keys(manifest.files).filter(name => /\.(js|html)$/.test(name))])];
    for (const name of names) {
        const {data, headers} = await get(`${base}${name}`);
        if (digest(data) !== manifest.files[name] || headers['cache-control'] !== 'no-store') {
            throw new Error(`HTTP配信内容が一致しません: ${name}`);
        }
        if (name.endsWith('.js') && !headers['content-type'].startsWith('text/javascript')) {
            throw new Error(`JavaScriptのContent-Typeが不正です: ${name}`);
        }
    }
    console.log(`HTTP確認成功: ${names.length}ファイル（エディター・全JSチャンク・確認用SB3・機能拡張・バナー）`);
}

async function main () {
    const args = process.argv.slice(2);
    if (args.includes('--help')) {
        console.log('npm run preview:security -- [start|build|serve|check] [--port 8601]\n既定はstart（ビルドして配信）。停止はCtrl+C。\nTW_PLUS_SECURITY_PREVIEW_ROOTでビルド済み共通パッケージの絶対パスを指定できます。');
        return;
    }
    const command = args[0] && !args[0].startsWith('--') ? args.shift() : 'start';
    const portIndex = args.indexOf('--port');
    const port = portIndex === -1 ? 8601 : Number(args.splice(portIndex, 2)[1]);
    if (!['start', 'build', 'serve', 'check'].includes(command) || args.length ||
        !Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('引数が不正です。--helpを確認してください。');
    if (command === 'check') {
        // launchctl returns before the child has finished validating its files.
        for (let attempt = 0; attempt < 10; attempt++) {
            try {
                return await checkHttp(port);
            } catch (error) {
                if (error.code !== 'ECONNREFUSED' || attempt === 9) throw error;
                await delay(500);
            }
        }
    }
    if (command === 'build') return buildSnapshot(port);
    // Fail on a conflicting server before doing an expensive build; never kill it.
    const probe = http.createServer();
    await listen(probe, port);
    await new Promise(resolve => probe.close(resolve));
    const {directory, manifest} = command === 'start' ? await buildSnapshot(port) : await currentSnapshot(port);
    const server = createServer(directory, manifest);
    await listen(server, port);
    try {
        await checkHttp(port, manifest);
    } catch (error) {
        server.close();
        throw error;
    }
    const url = new URL(`http://127.0.0.1:${port}/editor.html`);
    url.search = new URLSearchParams({lang: 'ja',
        project_url: `http://127.0.0.1:${port}/${fixturePath}/extension-security-preview.sb3`}).toString();
    console.log(`\n確認URL: ${url}\n配信先: ${directory}\n停止: このターミナルでCtrl+C`);
    for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => server.close(() => process.exit(0)));
}

if (require.main === module) main().catch(error => {
    console.error(`ローカル確認を開始できません: ${error.message}`);
    if (error.code === 'EADDRINUSE') console.error('ポートは使用中です。既存の配信を確認して停止するか、--portで変更してください。');
    process.exitCode = 1;
});

module.exports = {createManifest, validateSnapshot, createServer, listen, checkHttp};
