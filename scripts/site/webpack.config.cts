const path: typeof import('node:path') = require('node:path');
const fs = require('node:fs');
const {execFileSync} = require('node:child_process');
const {createRequire} = require('node:module');
if (!process.env.E2E_GUI_ROOT || !path.isAbsolute(process.env.E2E_GUI_ROOT)) throw new Error('An absolute GUI checkout is required');
// The host owns its application configuration; the site selects only its browser build.
const gui = process.env.E2E_GUI_ROOT;
const config = require(path.join(gui, 'webpack.config.js'))[0];
const hostRequire = createRequire(path.join(gui, 'package.json'));
// Resolved from this file, not the working directory: the site build runs with the GUI checkout as
// its cwd, so `path.resolve` here would have reached the GUI's install instead of this one.
const rootRequire = createRequire(path.join(__dirname, '..', '..', 'package.json'));
const projectSavePreviewRoot = process.env.TW_PLUS_PROJECT_SAVE_PREVIEW_ROOT;
if (projectSavePreviewRoot && !path.isAbsolute(projectSavePreviewRoot)) {
    throw new Error('The project save preview requires an absolute package root');
}
const projectSaveRequire = projectSavePreviewRoot ?
    createRequire(path.join(projectSavePreviewRoot, 'package.json')) : rootRequire;
if (projectSavePreviewRoot) {
    for (const name of ['sb3-toolchain', 'turbowarp-plus-editor-project-folder', 'turbowarp-plus-editor-git']) {
        const manifest = path.join(projectSavePreviewRoot, 'node_modules', '@kubohiroya', name, 'package.json');
        if (!fs.existsSync(manifest)) throw new Error(`Install @kubohiroya/${name} in the project save preview root`);
    }
}
const optionalProjectSaveEntry = (specifier, requiredForPreview = false) => {
    try {
        return projectSaveRequire.resolve(specifier);
    } catch (error) {
        if ((projectSavePreviewRoot && requiredForPreview) ||
            !['ERR_PACKAGE_PATH_NOT_EXPORTED', 'MODULE_NOT_FOUND'].includes(error.code)) throw error;
        return undefined;
    }
};
const toolchainManifest = optionalProjectSaveEntry('@kubohiroya/sb3-toolchain/package.json', true);
const toolchainPackage = toolchainManifest && JSON.parse(fs.readFileSync(toolchainManifest, 'utf8'));
const toolchainBrowser = toolchainPackage?.exports?.['./browser']?.import;
const projectUnpackEntry = toolchainBrowser && path.resolve(path.dirname(toolchainManifest), toolchainBrowser);
if (projectSavePreviewRoot && !projectUnpackEntry) throw new Error('The preview toolchain must export ./browser');
const projectUnpackHashSource = projectUnpackEntry && path.dirname(
    createRequire(projectUnpackEntry).resolve('@noble/hashes/legacy.js'));
const saveCommitEntry = optionalProjectSaveEntry('@kubohiroya/turbowarp-plus-editor-git/task-queue', true);
const initialCommitEntry = optionalProjectSaveEntry('@kubohiroya/turbowarp-plus-editor-git/initial-commit');
const repositorySeedEntry = optionalProjectSaveEntry('@kubohiroya/turbowarp-plus-project-folder-starter/seed');
const authPackage = '@kubohiroya/turbowarp-plus-editor-auth';
const authEntry = optionalProjectSaveEntry(authPackage) ?? rootRequire.resolve(authPackage);
const creationAuth = initialCommitEntry && repositorySeedEntry && projectUnpackEntry && rootRequire(authEntry);
const repositoryCreation = typeof creationAuth?.createRepositoryCreationClient === 'function' &&
    typeof creationAuth.createCloudflareRepositoryCreationAuthorization === 'function';
const repositoryLicenses = repositoryCreation ? [
    {id: 'MPL-2.0', text: fs.readFileSync(path.resolve(__dirname, '../../LICENSE.MPL-2.0'), 'utf8')},
    {id: 'GPL-3.0-only', text: fs.readFileSync(path.resolve(__dirname, '../../LICENSE'), 'utf8')}
] : [];
// Standalone webpack builds also carry the revision of the Editor checkout that produced them.
const editorRevision = execFileSync('git', ['rev-parse', 'HEAD'], {
    cwd: path.join(__dirname, '..', '..'), encoding: 'utf8'
}).trim();
const revisionField = process.env.TW_PLUS_DESKTOP_SOURCE ? 'editorRevision' : 'siteRevision';
const preview = projectSavePreviewRoot ? {
    projectSavePreview: true,
    revision: execFileSync('git', ['rev-parse', 'HEAD'], {cwd: gui, encoding: 'utf8'}).trim()
} : {};
config.plugins.push({
    apply(compiler) {
        compiler.hooks.emit.tap('EditorRevision', compilation => {
            const json = JSON.stringify({[revisionField]: editorRevision, ...preview}) + '\n';
            compilation.assets['build-info.json'] = {source: () => json, size: () => Buffer.byteLength(json)};
        });
    }
});
const localCatalogFile = process.env.TW_PLUS_LOCAL_CATALOG_INPUT;
let localCatalog = null;
if (localCatalogFile) {
    if (!path.isAbsolute(localCatalogFile) || process.env.TW_PLUS_CATALOG_PREVIEW !== '1') {
        throw new Error('Local catalog input is supported only by the explicit preview build');
    }
    localCatalog = JSON.parse(fs.readFileSync(localCatalogFile, 'utf8'));
}
// Compile the example sources while preserving their historical browser URLs.
config.plugins.push(new (hostRequire('copy-webpack-plugin'))({patterns: [{
    from: '*.ts',
    context: path.join(__dirname, '..', '..', 'examples', 'extensions'),
    to: 'static/extensions/[name].js',
    toType: 'template',
    transform: (source, file) => rootRequire('esbuild').transformSync(source.toString(),
        {loader: 'ts', target: 'es2017', sourcefile: file}).code
}]}));
const bffOrigin = process.env.TW_PLUS_GIT_BFF_ORIGIN;
const proxyOrigin = process.env.TW_PLUS_GIT_PROXY_ORIGIN;
const cloudflareGit = bffOrigin || proxyOrigin ? {bffOrigin, proxyOrigin} : null;
if (cloudflareGit && ![bffOrigin, proxyOrigin].every(value => {
    const url = value && URL.parse(value);
    return url && url.protocol === 'https:' && url.origin === value;
})) throw new Error('Cloudflare Git requires both exact HTTPS origins');
config.plugins.push(new (hostRequire('webpack').DefinePlugin)({
    __TW_PLUS_EDITOR_VERSION__: JSON.stringify(rootRequire('./package.json').version),
    __TW_PLUS_LOCAL_CATALOG__: JSON.stringify(localCatalog),
    __TW_PLUS_GIT_CLOUDFLARE__: JSON.stringify(cloudflareGit),
    __TW_PLUS_PUBLIC_GIT_PROXY_ORIGIN__: JSON.stringify(cloudflareGit?.proxyOrigin ?? null),
    __TW_PLUS_REPOSITORY_LICENSES__: JSON.stringify(repositoryLicenses),
    __TW_PLUS_SB3_TOOLCHAIN_VERSION__: JSON.stringify(toolchainPackage?.version ?? null),
    __TW_PLUS_CAPTURE_EDITOR_HOST__: process.env.TW_PLUS_TEST_EDITOR_HOST === '1' ?
        'window.__twPlusCaptureEditorHost' : 'undefined'
}));
// The host owns every additional module; the fork only consults this optional build-time value.
const bridge = path.join(__dirname, '..', '..', 'site', 'gui-integration', 'index.ts');
const hookSource = fs.readFileSync(path.join(gui, 'src', 'addons', 'hooks.js'), 'utf8');
if (!hookSource.includes('getHostIntegration') || !hookSource.includes('__TW_GUI_HOST__')) {
    throw new Error('The pinned GUI does not expose the optional host bridge');
}
const injections: Record<string, string | string[]> = {
    __TW_GUI_HOST__: bridge,
    __TW_PLUS_ADDON_SETTINGS__: [path.join(gui, 'src', 'addons', 'settings-store-singleton.js'), 'default'],
    __TW_PLUS_FILE_UPLOADER__: path.join(gui, 'src', 'lib', 'file-uploader.js'),
    __TW_GUI_ADDON_MESSAGES__: path.join(gui, 'src', 'addons', 'addons-l10n', 'en.json'),
    __TW_PLUS_PROJECT_FOLDER_SET_FILE_HANDLE__: [path.join(gui, 'src', 'reducers', 'tw.js'), 'setFileHandle'],
    __TW_PLUS_PROJECT_FOLDER_SET_UNCHANGED__: [path.join(gui, 'src', 'reducers', 'project-changed.js'), 'setProjectUnchanged'],
    __TW_PLUS_WORKSPACE_HUB_SET_CHANGED__: [path.join(gui, 'src', 'reducers', 'project-changed.js'), 'setProjectChanged'],
    __TW_PLUS_PROJECT_FOLDER_SET_TITLE__: [path.join(gui, 'src', 'reducers', 'project-title.js'), 'setProjectTitle'],
    __TW_PLUS_PROJECT_FOLDER_LOAD_COSTUME__: [hostRequire.resolve('scratch-vm/src/import/load-costume.js'), 'loadCostume'],
    __TW_PLUS_PROJECT_FOLDER_LOAD_SOUND__: [hostRequire.resolve('scratch-vm/src/import/load-sound.js'), 'loadSound']
};
if (projectUnpackEntry) {
    injections.__TW_PLUS_UNPACK_PROJECT_FOLDER__ = [projectUnpackEntry, 'unpackSb3'];
    injections.__TW_PLUS_VALIDATE_PROJECT_FOLDER__ = [projectUnpackEntry, 'validateSourceFiles'];
}
injections.__TW_PLUS_REVISION_GUI__ = [path.join(gui, 'src/containers/gui.jsx'), 'default'];
injections.__TW_PLUS_REVISION_APP_STATE__ = [path.join(gui, 'src/lib/app-state-hoc.jsx'), 'default'];
injections.__TW_PLUS_REVISION_RUN_ADDONS__ = [path.join(gui, 'src/addons/entry.js'), 'default'];
injections.__TW_PLUS_REVISION_PROJECT_STATE__ = path.join(gui, 'src/reducers/project-state.js');
injections.__TW_PLUS_REVISION_BLOCKLY__ = [path.join(gui, 'src/lib/tw-lazy-scratch-blocks.js'), 'default'];
injections.__TW_PLUS_REVISION_DESERIALIZE_BLOCKS__ = [hostRequire.resolve('scratch-vm/src/serialization/sb3.js'), 'deserializeBlocks'];
if (saveCommitEntry) {
    injections.__TW_PLUS_CREATE_SAVE_COMMIT_QUEUE__ = [saveCommitEntry, 'createSaveCommitQueue'];
    injections.__TW_PLUS_CREATE_SAVE_COMMIT_JOURNAL__ = [saveCommitEntry, 'createIndexedDbSaveCommitJournal'];
    injections.__TW_PLUS_PROJECT_SAVE_LOCK__ = [saveCommitEntry, 'withGitMutationLock'];
}
if (repositoryCreation) {
    injections.__TW_PLUS_COMPOSE_REPOSITORY_SEED__ = [repositorySeedEntry, 'composeRepositorySeed'];
    injections.__TW_PLUS_CREATE_REPOSITORY_CLIENT__ = [authEntry, 'createRepositoryCreationClient'];
    injections.__TW_PLUS_CREATE_CLOUDFLARE_REPOSITORY_AUTH__ = [authEntry, 'createCloudflareRepositoryCreationAuthorization'];
    injections.__TW_PLUS_CREATE_CLOUDFLARE_GIT_AUTH__ = [authEntry, 'createCloudflareGitAuth'];
    injections.__TW_PLUS_PREPARE_INITIAL_REPOSITORY__ = [initialCommitEntry, 'prepareInitialRepository'];
    injections.__TW_PLUS_PUSH_INITIAL_REPOSITORY__ = [initialCommitEntry, 'pushInitialRepository'];
}
// Use one set of built modules for the menu, variable pane and function pane.
const historyPreview = process.env.TW_PLUS_HISTORY_PREVIEW_ROOT;
if (historyPreview && !path.isAbsolute(historyPreview)) throw new Error('Expected an absolute history preview root');
const historyRequire = historyPreview ? createRequire(path.join(historyPreview, 'package.json')) : rootRequire;
const historySources: string[] = [];
if (historyPreview || rootRequire('./package.json').devDependencies['@kubohiroya/turbowarp-algorithm-trace']) {
    injections.__TW_PLUS_HISTORY__ = historyRequire.resolve('@kubohiroya/turbowarp-plus-editor-sprite-panes/operation-history');
    const traceEntry = historyRequire.resolve('@kubohiroya/turbowarp-algorithm-trace');
    const playbackEntry = historyRequire.resolve('@kubohiroya/turbowarp-structured-data-visualizer/playback');
    injections.__TW_PLUS_TRACE__ = traceEntry;
    injections.__TW_PLUS_PLAYBACK__ = playbackEntry;
    historySources.push(path.dirname(traceEntry), path.dirname(playbackEntry));
}
config.plugins.push(new (hostRequire('webpack').ProvidePlugin)(injections));
config.module.rules.push({
    include: ['fonts-modal.jsx', 'manage-font.jsx'].map(file =>
        fs.realpathSync(path.join(gui, 'src/components/tw-fonts-modal', file))),
    enforce: 'pre',
    use: path.join(__dirname, 'connect-fonts-modal.cts')
});
config.module.rules.push({
    include: fs.realpathSync(path.join(gui, 'src/addons/addons/hide-flyout/userscript.js')),
    enforce: 'pre',
    use: path.join(__dirname, 'connect-hide-flyout.cts')
});
config.module.rules.push({
    include: fs.realpathSync(path.join(gui, 'src/containers/sb3-downloader.jsx')),
    enforce: 'pre',
    use: path.join(__dirname, 'connect-project-save.cts')
});
config.module.rules.push({
    include: fs.realpathSync(path.join(gui, 'src/components/menu-bar/menu-bar.jsx')),
    enforce: 'pre',
    use: path.join(__dirname, 'connect-menu-bar-controls.cts')
});
config.module.rules.push({
    include: fs.realpathSync(path.join(gui, 'src/components/menu-bar/tw-save-status.jsx')),
    enforce: 'pre',
    use: path.join(__dirname, 'connect-save-status.cts')
});
config.module.rules.push({
    include: ['addons/debugger/userscript.js', 'addons/debugger/logs.js', 'addons/mediarecorder/userscript.js',
        'settings-store.js'].map(file => fs.realpathSync(path.join(gui, 'src/addons', file))),
    enforce: 'pre',
    use: path.join(__dirname, 'connect-addon-menu-buttons.cts')
});
config.module.rules.push({
    include: fs.realpathSync(path.join(gui, 'src/lib/sb-file-uploader-hoc.jsx')),
    enforce: 'pre',
    use: path.join(__dirname, 'connect-project-file-picker.cts')
});
config.module.rules.push({
    include: fs.realpathSync(path.join(gui, 'src/lib/tw-packager-integration-hoc.jsx')),
    enforce: 'pre',
    use: path.join(__dirname, 'connect-project-export.cts')
});
config.module.rules.push({
    include: fs.realpathSync(path.join(gui, 'src/lib/tw-state-manager-hoc.jsx')),
    enforce: 'pre',
    use: path.join(__dirname, 'connect-stage-fullscreen-routing.cts')
});
// Local integration tests can use a built Workbench checkout before its npm release.
const localWorkbench = process.env.TW_PLUS_WORKBENCH_PREVIEW_ROOT;
if (localWorkbench && !path.isAbsolute(localWorkbench)) throw new Error('Expected an absolute Workbench path');
const workbenchPackage = localWorkbench ? createRequire(path.join(localWorkbench, 'package.json')) : rootRequire;
const workbenchEntry = workbenchPackage.resolve('@kubohiroya/turbowarp-plus-editor-workbench');
const workbenchSource = path.dirname(workbenchEntry);
const workbenchExports = JSON.parse(fs.readFileSync(path.join(workbenchSource, '..', 'package.json'), 'utf8')).exports;
if (workbenchExports['./panel-host']) {
    config.plugins.push(new (hostRequire('webpack').ProvidePlugin)({
        __TW_PLUS_PANEL_HOST__: workbenchPackage.resolve('@kubohiroya/turbowarp-plus-editor-workbench/panel-host')
    }));
}
if (!process.env.TW_PLUS_DESKTOP_SOURCE) {
    // Give only the GUI project URL fetcher the browser host's URL resolution.
    config.module.rules.push({
        include: fs.realpathSync(path.join(gui, 'src/lib/project-fetcher-hoc.jsx')),
        enforce: 'pre',
        use: path.join(__dirname, 'connect-project-fetch.cts')
    });
    // The web editor supplies its own project-title callback at the existing mount.
    config.module.rules.push({
        include: fs.realpathSync(path.join(gui, 'src/playground/editor.jsx')),
        enforce: 'pre',
        use: {loader: path.join(__dirname, 'connect-editor-tab-title.cts'),
            options: {projectView: Boolean(workbenchExports['./project-view'])}}
    });
}
// Resolve shared packages to the host's copies, once.
//
// A module this repository supplies is resolved from here, so `react` would come from this
// repository's node_modules: React 18 against the host's 16 at the time of writing. Two copies in
// one bundle break what they are for — hooks throw and context does not cross between them — and
// the host's tree is the one that mounts. Fail loudly if the copy is missing rather than silently
// bundling a second one.
//
// The other three are shared for the same reason: both sides pass React elements, props and
// archives across the socket, and the pin in site/source.json is what makes it one version. A
// second copy would be the same code with its own module state. Neither the Loader nor the review
// dialog is in this list any more — the GUI depends on neither, so this repository's copies are the
// only ones.
// The renderer, storage and bitmap adapter are the GUI's too: the test run view's frame page (issue #774) builds a
// VM of its own with them, which must be the same code the editor's VM runs with.
for (const name of ['react', 'react-dom', 'prop-types', 'lodash.bindall', '@turbowarp/jszip', 'scratch-vm', 'react-intl', 'react-redux',
    'scratch-render', '@turbowarp/scratch-storage', '@turbowarp/scratch-svg-renderer']) {
    const copy = path.join(gui, 'node_modules', name);
    if (!fs.existsSync(copy)) throw new Error(`The pinned GUI has no ${name} to resolve against`);
    config.resolve.alias[name] = copy;
}
// Transpile the modules this repository supplies to the GUI.
//
// The host's babel rule covers its own `src` only, so these were parsed as plain JS by webpack 4,
// whose parser predates optional chaining. One such module built anyway and the next did not,
// which is the worst way to find this out: the syntax a file happens to use decided whether the
// build worked. Give them the same treatment the host gives its own sources instead.
//
// JSX is included because this repository supplies React views too — the library tab the host
// renders. The host's react-intl plugin is not: these views carry their own text, since what they
// say is this distribution's rather than part of the editor's translations. CSS and images need no
// rule of their own: the host's rules for those match by extension alone, so a stylesheet imported
// from here becomes a CSS module exactly as one of its own does.
const transferSource = path.dirname(rootRequire.resolve('@kubohiroya/turbowarp-plus-editor-script-transfer'));
config.resolve.alias['@kubohiroya/turbowarp-plus-editor-script-transfer$'] = path.join(transferSource, 'index.js');
config.resolve.alias['@kubohiroya/turbowarp-plus-editor-recorder$'] = rootRequire.resolve('@kubohiroya/turbowarp-plus-editor-recorder');
config.resolve.alias['@kubohiroya/turbowarp-plus-editor-guide/host$'] = rootRequire.resolve('@kubohiroya/turbowarp-plus-editor-guide/host');
// The guide's block class alone, for the IDs the Packager hands to this build's page (site/extension-host/builtins.ts).
config.resolve.alias['@kubohiroya/turbowarp-plus-editor-guide/extension$'] = rootRequire.resolve('@kubohiroya/turbowarp-plus-editor-guide/extension');
config.resolve.alias['@kubohiroya/turbowarp-plus-editor-workbench$'] = workbenchEntry;
// The actor-state blocks the integration registers in the VM. Webpack 4 does not read package exports, so the
// entry needs an alias, and its modules need the transpilation below.
const actorStateEntry = rootRequire.resolve('@kubohiroya/turbowarp-plus-editor-actor-state');
config.resolve.alias['@kubohiroya/turbowarp-plus-editor-actor-state$'] = actorStateEntry;
const actorStateSource = path.dirname(actorStateEntry);
// The workspace hub (turbowarp-plus-editor#991). Its tab side is bundled through the alias and the
// transpilation below. Its SharedWorker script is copied as it is, under the pinned version, to the path
// site/plus-integration.ts names; only browsers that have SharedWorker run it.
const workspaceHubEntry = rootRequire.resolve('@kubohiroya/turbowarp-plus-editor-workspace-hub');
const workspaceHubSource = path.dirname(workspaceHubEntry);
config.resolve.alias['@kubohiroya/turbowarp-plus-editor-workspace-hub$'] = workspaceHubEntry;
config.plugins.push(new (hostRequire('copy-webpack-plugin'))({patterns: [{
    from: rootRequire.resolve('@kubohiroya/turbowarp-plus-editor-workspace-hub/hub-worker.js'),
    to: `static/workspace-hub/${rootRequire('@kubohiroya/turbowarp-plus-editor-workspace-hub/package.json').version}/hub-worker.js`,
    // Served byte for byte as npm published it: the minifier would rewrite it and move its notices.
    info: {minimized: true}
}]}));
// The layout and the project search read projects through this package. Webpack 4 does not read
// package exports, so each subpath needs an alias, and its modules need the transpilation below. The
// subpaths are read from the manifest, as for the windows below, so a new one cannot be left out.
const projectModelSource = path.dirname(rootRequire.resolve('@kubohiroya/turbowarp-plus-editor-project-model/project-search'));
for (const entry of Object.keys(JSON.parse(fs.readFileSync(path.join(projectModelSource, '..', 'package.json'), 'utf8')).exports)
    .filter(key => key.startsWith('./'))) {
    const specifier = `@kubohiroya/turbowarp-plus-editor-project-model/${entry.slice(2)}`;
    config.resolve.alias[`${specifier}$`] = rootRequire.resolve(specifier);
}
// The in-page windows, split out of the layout in the same way: every export gets an alias, read from the
// manifest beside the `dist` its entries are in, so a new one cannot be left out. Their stylesheet is global.
const windowsSource = path.dirname(rootRequire.resolve('@kubohiroya/turbowarp-plus-editor-windows'));
for (const entry of Object.keys(JSON.parse(fs.readFileSync(path.join(windowsSource, '..', 'package.json'), 'utf8')).exports)) {
    const specifier = `@kubohiroya/turbowarp-plus-editor-windows${entry.slice(1)}`;
    config.resolve.alias[`${specifier}$`] = rootRequire.resolve(specifier);
}
const windowsStyles = config.resolve.alias['@kubohiroya/turbowarp-plus-editor-windows/styles.css$'];
// The panes inside a sprite editing tab, split out of the layout in the same way. The layout imports
// them too, and three of them carry a global stylesheet.
const spritePanesGlobalStyleEntries = ['sprite-asset-pane.css', 'sprite-editor-toolbar.css', 'sprite-properties.css'];
const spritePanesSource = path.dirname([
    'sprite-asset-pane', 'sprite-message-pane', 'sprite-function-pane', 'sprite-properties', 'sprite-editor-toolbar', 'sprite-clone-inspector', 'temporary-variables', 'block-image', 'script-start', 'native-tile-title',
    ...spritePanesGlobalStyleEntries
].map(entry => {
    const specifier = `@kubohiroya/turbowarp-plus-editor-sprite-panes/${entry}`;
    return config.resolve.alias[`${specifier}$`] = historyRequire.resolve(specifier);
})[0]);
// The code views, split out in the same way: every export gets an alias, read from the manifest so a
// new one cannot be left out. Their stylesheet is global.
const codeViewsExports = Object.keys(rootRequire('@kubohiroya/turbowarp-plus-editor-code-views/package.json').exports)
    .filter(entry => entry !== './package.json');
for (const entry of codeViewsExports) {
    const specifier = `@kubohiroya/turbowarp-plus-editor-code-views${entry.slice(1)}`;
    config.resolve.alias[`${specifier}$`] = rootRequire.resolve(specifier);
}
const codeViewsSource = path.dirname(config.resolve.alias['@kubohiroya/turbowarp-plus-editor-code-views$']);
// Webpack 4 cannot resolve svg-path-properties 2.x through its conditional exports.
const pathPropertiesEntry = createRequire(config.resolve.alias['@kubohiroya/turbowarp-plus-editor-code-views$']).resolve('svg-path-properties');
config.resolve.alias['svg-path-properties$'] = pathPropertiesEntry;
// The web fonts, split out in the same way. Their stylesheet is global too.
for (const entry of Object.keys(rootRequire('@kubohiroya/turbowarp-plus-editor-fonts/package.json').exports)
    .filter(entry => entry !== './package.json')) {
    const specifier = `@kubohiroya/turbowarp-plus-editor-fonts${entry.slice(1)}`;
    config.resolve.alias[`${specifier}$`] = rootRequire.resolve(specifier);
}
const fontsSource = path.dirname(config.resolve.alias['@kubohiroya/turbowarp-plus-editor-fonts$']);
// The test run view and its runner (issue #774), split out in the same way.
for (const entry of Object.keys(JSON.parse(fs.readFileSync(path.join(path.dirname(
    rootRequire.resolve('@kubohiroya/turbowarp-plus-editor-test')), '..', 'package.json'), 'utf8')).exports)) {
    const specifier = `@kubohiroya/turbowarp-plus-editor-test${entry.slice(1)}`;
    config.resolve.alias[`${specifier}$`] = rootRequire.resolve(specifier);
}
const testRunSource = path.dirname(config.resolve.alias['@kubohiroya/turbowarp-plus-editor-test$']);
const fontsStyles = config.resolve.alias['@kubohiroya/turbowarp-plus-editor-fonts/styles.css$'];
const codeViewsStyles = config.resolve.alias['@kubohiroya/turbowarp-plus-editor-code-views/styles.css$'];
// editor.css and targets.css are CSS modules the host passes in; the others are global.
const layoutGlobalStyleEntries = ['sprite-layout-menu.css', 'debugger-panel.css', 'edit-menu.css', 'info-menu.css',
    'project-file-menu.css', 'project-catalog.css', 'project-load-progress.css', 'project-search.css', 'stage-controls.css'];
// Every subpath the package exports, read from its manifest so a new one cannot be left out. The package does not
// export its manifest; it sits beside the `dist` its entries are in.
for (const entry of Object.keys(workbenchExports).filter(key => key.startsWith('./'))) {
    const specifier = `@kubohiroya/turbowarp-plus-editor-workbench/${entry.slice(2)}`;
    config.resolve.alias[`${specifier}$`] = workbenchPackage.resolve(specifier);
}
config.module.rules.push({
    include: fs.realpathSync(workbenchPackage.resolve('@kubohiroya/turbowarp-plus-editor-workbench/sprite-tabs')),
    enforce: 'pre',
    use: path.join(__dirname, 'connect-sprite-tabs.cts')
});
for (const specifier of ['@kubohiroya/turbowarp-plus-editor-project-folder', '@kubohiroya/turbowarp-plus-editor-project-folder/explorer',
    '@kubohiroya/turbowarp-plus-editor-project-folder/snapshot-workflows',
    '@kubohiroya/turbowarp-plus-editor-git', '@kubohiroya/turbowarp-plus-editor-git/style.css',
    ...['project-publication', 'cloudflare-publication', 'project-commit-dialog', 'project-publication-dialog',
        'project-repository-creation', 'project-repository-host', 'project-version-preview', 'repository-rename',
        'save-commit-workflows', 'pages-asset-publication', 'local-repository'].map(entry => `@kubohiroya/turbowarp-plus-editor-git/${entry}`)]) {
    config.resolve.alias[`${specifier}$`] = projectSaveRequire.resolve(specifier);
}
config.resolve.alias[`${authPackage}$`] = authEntry;
config.resolve.extensions = [...(config.resolve.extensions || ['.wasm', '.mjs', '.js', '.json']), '.ts', '.tsx'];
const siteSource = path.join(__dirname, '..', '..', 'site');
// Both the web and Desktop renderers request the upstream Backpack container.
config.resolve.alias['../../containers/backpack.jsx$'] =
    path.join(siteSource, 'gui-integration', 'containers', 'tw-disabled-backpack.ts');
// Share the original fullscreen artwork with the stage display menu.
config.resolve.alias['@tw-plus/gui-stage-fullscreen-icon$'] =
    path.join(gui, 'src', 'components', 'stage-header', 'icon--fullscreen.svg');
config.resolve.alias['@tw-plus/gui-stage-exit-fullscreen-icon$'] =
    path.join(gui, 'src', 'components', 'stage-header', 'icon--unfullscreen.svg');
config.resolve.alias['@tw-plus/gui-mode$'] = path.join(gui, 'src', 'reducers', 'mode.js');
config.resolve.alias['@tw-plus/gui-block-category-artwork$'] =
    path.join(gui, 'src', 'addons', 'addons', 'block-palette-icons', '_runtime_entry.js');
// Override addon defaults in Plus without changing the pinned GUI sources. The add-on API, the
// settings store and the settings page each import the generated list by one of these requests.
const addonManifests = path.join(siteSource, 'addon-manifests.ts');
for (const request of ['./generated/addon-manifests', '../generated/addon-manifests']) {
    config.resolve.alias[`${request}$`] = addonManifests;
}
config.resolve.alias['@tw-plus/upstream-addon-manifests$'] =
    path.join(gui, 'src', 'addons', 'generated', 'addon-manifests.js');
const backpackSurface = path.join(siteSource, 'editor-backpack');
config.resolve.alias['@tw-plus/backpack-window-host$'] = path.join(backpackSurface, 'window-host.ts');
const layoutRequire = createRequire(workbenchEntry);
const dockviewEntry = layoutRequire.resolve('dockview');
const dockviewRequire = createRequire(dockviewEntry);
config.resolve.alias['dockview$'] = dockviewEntry;
config.resolve.alias['dockview-core$'] = dockviewRequire.resolve('dockview-core');
const dockviewStyles = layoutRequire.resolve('dockview/dist/styles/dockview.css');
config.resolve.alias['dockview/dist/styles/dockview.css$'] = dockviewStyles;
config.plugins.push(new (hostRequire('copy-webpack-plugin'))({patterns: [
    {from: path.join(path.dirname(layoutRequire.resolve('dockview/package.json')), 'LICENCE.md'),
        to: 'notices/dockview/LICENCE.md'},
    {from: path.join(path.dirname(dockviewRequire.resolve('dockview-core/package.json')), 'LICENCE.md'),
        to: 'notices/dockview-core/LICENCE.md'}
]}));
const globalStyles = layoutGlobalStyleEntries.map(entry => config.resolve.alias[`@kubohiroya/turbowarp-plus-editor-workbench/${entry}$`]);
globalStyles.push(rootRequire.resolve('@kubohiroya/turbowarp-plus-editor-pair-programming/styles.css'));
// The block editor's Plus theme is global: its class names are the data editor's plusBlockEditorClassNames.
globalStyles.push(rootRequire.resolve('@kubohiroya/turbowarp-extension-data-editor/plus.css'));
globalStyles.push(config.resolve.alias['@kubohiroya/turbowarp-plus-editor-git/style.css$'], windowsStyles, codeViewsStyles, fontsStyles,
    ...spritePanesGlobalStyleEntries.map(entry => config.resolve.alias[`@kubohiroya/turbowarp-plus-editor-sprite-panes/${entry}$`]));
const cssModules = config.module.rules.find(rule => rule.test?.test('styles.css'));
const previewReloadStyles = path.join(siteSource, 'styles', 'preview-reload.css');
cssModules.exclude = [cssModules.exclude, dockviewStyles, ...globalStyles, previewReloadStyles].filter(Boolean);
config.module.rules.push({test: /\.css$/, include: [dockviewStyles, ...globalStyles],
    use: ['style-loader', {loader: 'css-loader', options: {modules: false}}]});
// Bundle the pinned stylesheet for all renderers, including Desktop and offline projects.
config.module.rules.push({
    include: previewReloadStyles,
    use: ['style-loader', {loader: 'css-loader', options: {modules: false}},
        path.join(__dirname, 'load-preview-reload-css.cts')]
});
config.entry['git-project-preview'] = path.join(siteSource, 'git-project-preview-player.tsx');
config.plugins.push(new (hostRequire('html-webpack-plugin'))({
    chunks: ['git-project-preview'],
    filename: 'git-project-preview.html',
    title: 'Project Version'
}));
// The test run view's tests run in this page, with a VM of its own (issue #774).
config.entry['test-frame'] = path.join(siteSource, 'test-run', 'frame.ts');
config.plugins.push(new (hostRequire('html-webpack-plugin'))({
    chunks: ['test-frame'], filename: 'test-frame.html', title: 'Test'
}));
config.entry['backpack-popout'] = path.join(backpackSurface, 'child.ts');
config.plugins.push(new (hostRequire('html-webpack-plugin'))({
    chunks: ['backpack-popout'], filename: 'backpack-popout.html',
    template: path.join(backpackSurface, 'backpack-popout.html')
}));
config.entry['stage-popout'] = config.entry['backpack-popout'];
config.plugins.push(new (hostRequire('html-webpack-plugin'))({
    chunks: ['stage-popout'], filename: 'stage-popout.html',
    title: 'Stage',
    template: path.join(siteSource, 'editor-layout', 'stage-popout.html')
}));
config.plugins.push(new (hostRequire('html-webpack-plugin'))({
    chunks: [], filename: 'dockview-popout.html', title: 'TurboWarp Plus Editor'
}));
config.module.rules.push({test: /\.tsx?$/, include: [
    siteSource,
    path.resolve(__dirname, '../desktop'), workbenchSource
], loader: path.join(__dirname, 'transpile-local-typescript.cts')});
config.module.rules.push({
    include: path.join(gui, 'src/components/loader/loader.jsx'),
    enforce: 'pre',
    use: path.join(__dirname, 'connect-project-load-progress.cts')
});
const vmRequire = createRequire(hostRequire.resolve('scratch-vm/package.json'));
config.module.rules.push({
    include: vmRequire.resolve('scratch-parser'),
    enforce: 'pre',
    use: path.join(__dirname, 'connect-shared-project-archive.cts')
});
// Webpack 4 needs an alias for the protocol export used by the pinned document-data package.
const documentDataRequire = createRequire(rootRequire.resolve('@kubohiroya/turbowarp-document-data/package.json'));
const documentSourcePackage = documentDataRequire.resolve('@kubohiroya/turbowarp-document-source/package.json');
const documentSourceRoot = path.dirname(documentSourcePackage);
config.resolve.alias['@kubohiroya/turbowarp-document-source/protocol$'] = path.resolve(
    documentSourceRoot, documentDataRequire(documentSourcePackage).exports['./protocol'].import
);
// The Code Views geometry dependency ships static class blocks in its CommonJS entry.
config.module.rules.push({
    include: pathPropertiesEntry,
    loader: hostRequire.resolve('babel-loader'),
    options: {
        babelrc: false, configFile: false,
        plugins: [hostRequire.resolve('@babel/plugin-proposal-class-static-block')],
        presets: [[hostRequire.resolve('@babel/preset-env'), {targets: {ie: '11'}, modules: false}]]
    }
});
config.module.rules.push({test: /\.jsx?$/, include: [
    siteSource, path.dirname(rootRequire.resolve('@kubohiroya/turbowarp-sb3-save-format/package.json')),
    documentSourceRoot, transferSource, workbenchSource, codeViewsSource, fontsSource,
    projectModelSource, windowsSource, spritePanesSource, ...historySources, testRunSource, actorStateSource, workspaceHubSource,
    ...(projectUnpackEntry ? [path.dirname(projectUnpackEntry), projectUnpackHashSource] : []),
    ...(repositoryCreation ? [path.dirname(repositorySeedEntry)] : [])
],
    loader: hostRequire.resolve('babel-loader'),
    options: {babelrc: false, configFile: false,
        presets: [[hostRequire.resolve('@babel/preset-env'), {targets: {ie: '11'}, modules: false}],
            hostRequire.resolve('@babel/preset-react')]}});
// Also transpile a local VM source checkout used by integration previews.
const vmSource = fs.realpathSync(path.join(path.dirname(hostRequire.resolve('scratch-vm/package.json')), 'src'));
const paintSource = path.join(path.dirname(hostRequire.resolve('scratch-paint/package.json')), 'src');
config.module.rules.push({
    include: fs.realpathSync(path.join(paintSource, 'components/paint-editor/paint-editor.jsx')),
    enforce: 'pre',
    use: path.join(__dirname, 'connect-paint-fonts-button.cts')
});
config.module.rules.push({
    include: [
        path.join(gui, 'src/containers/sound-editor.jsx'),
        path.join(gui, 'src/containers/record-modal.jsx'),
        path.join(gui, 'src/lib/audio/audio-util.js'),
        path.join(gui, 'src/containers/paint-editor-wrapper.jsx'),
        path.join(paintSource, 'containers/paint-editor.jsx'),
        path.join(paintSource, 'helper/bitmap.js'),
        path.join(vmSource, 'virtual-machine.js')
    ].map(filename => fs.realpathSync(filename)),
    enforce: 'pre',
    use: path.join(__dirname, 'connect-asset-edits.cts')
});
if (!vmSource.includes(`${path.sep}node_modules${path.sep}`)) {
    config.module.rules.push({test: /\.jsx?$/, include: [vmSource], loader: hostRequire.resolve('babel-loader'),
        options: {babelrc: false, configFile: false,
            presets: [[hostRequire.resolve('@babel/preset-env'), {targets: {ie: '11'}, modules: false}]]}});
}
// Connect the document editor this repository supplies to the host's babel rule and its own
// package exports. The pinned GUI applied this helper while it still depended on the package; it
// no longer does, so the side that imports the package is the side that configures it. The helper
// resolves against the copy that provides it, which is this repository's install.
const {withDocumentEditorWebpack4} = rootRequire('@kubohiroya/turbowarp-plus-editor-document-editor/webpack4');
config.module.rules.push({
    include: fs.realpathSync(path.join(path.dirname(rootRequire.resolve('@kubohiroya/turbowarp-plus-editor-document-editor/webpack4')), 'src/client.js')),
    enforce: 'pre',
    use: path.join(__dirname, 'connect-document-edit-state.cts')
});
// The Loader's own helper, for the same reason: this repository imports the package, so it is the
// side that transpiles it for webpack 4's parser. `hostRoot` is still the GUI, because that is
// where babel-loader and preset-env are installed.
const {withExtensionLoaderWebpack4} = rootRequire('@kubohiroya/turbowarp-extension-loader/webpack4');
// Override only the add-mode intro in the pinned security review bundle.
const securityReview = rootRequire.resolve('@kubohiroya/turbowarp-extension-security-dialog/react');
config.module.rules.push({
    include: [securityReview, path.join(path.dirname(securityReview), 'react.mjs')],
    use: path.join(__dirname, 'extension-add-copy-loader.cts')
});
// The block editor helper aliases its subpaths to precompiled entries in this repository's install.
const {withBlockEditorWebpack4} = rootRequire('@kubohiroya/turbowarp-extension-data-editor/webpack4');
const {installPackageExports, packageDirectory} = require('./package-exports.cts');
installPackageExports(config, rootRequire, [
    '@kubohiroya/turbowarp-plus-editor-pair-programming',
    '@kubohiroya/turbowarp-extension-loader', '@kubohiroya/turbowarp-extension-security-dialog',
    '@kubohiroya/turbowarp-sb3-save-format', '@kubohiroya/turbowarp-extension-manifest'
]);
// The cache management screen the Workbench opens (issue #902), and the menu module its entry re-exports.
// Both export only `import` entries, so they are found from the Workbench's install and transpiled.
const workbenchRequire = createRequire(workbenchEntry);
const titleMenuSource = packageDirectory(workbenchRequire, '@kubohiroya/turbowarp-title-menu');
const titleMenuRequire = createRequire(path.join(titleMenuSource, 'package.json'));
const appShellSource = packageDirectory(titleMenuRequire, '@kubohiroya/turbowarp-app-shell');
installPackageExports(config, workbenchRequire, ['@kubohiroya/turbowarp-title-menu']);
installPackageExports(config, titleMenuRequire, ['@kubohiroya/turbowarp-app-shell']);
config.module.rules.push({test: /\.m?js$/, include: [fs.realpathSync(path.join(titleMenuSource, 'dist', 'lib')),
    fs.realpathSync(path.join(appShellSource, 'dist'))],
    loader: hostRequire.resolve('babel-loader'),
    options: {babelrc: false, configFile: false,
        presets: [[hostRequire.resolve('@babel/preset-env'), {targets: {ie: '11'}, modules: false}]]}});
const distributionEntry = rootRequire.resolve('@kubohiroya/sb3-toolchain/web-distribution');
config.resolve.alias['@kubohiroya/sb3-toolchain/web-distribution$'] = distributionEntry;
// Workbench 0.49 changes a project's extensions through the toolchain's project-extensions entry.
const projectExtensionsEntry = rootRequire.resolve('@kubohiroya/sb3-toolchain/project-extensions');
config.resolve.alias['@kubohiroya/sb3-toolchain/project-extensions$'] = projectExtensionsEntry;
// The whole manifest dist, not a list of its files: each manifest release can pull in another
// module of its own (0.9 added build-profile.js and index.js), and a missed one fails the build.
const distributionManifest = rootRequire.resolve('@kubohiroya/turbowarp-extension-manifest/distribution');
config.module.rules.push({
    // The toolchain's whole dist: project-extensions (Workbench 0.49) pulls in several of its modules.
    include: [path.dirname(distributionEntry), path.dirname(projectExtensionsEntry),
        path.dirname(distributionManifest)],
    loader: hostRequire.resolve('babel-loader'),
    options: {babelrc: false, configFile: false,
        presets: [[hostRequire.resolve('@babel/preset-env'), {targets: {ie: '11'}, modules: false}]]}
});
module.exports = withBlockEditorWebpack4(
    withExtensionLoaderWebpack4(withDocumentEditorWebpack4(config), {hostRoot: gui}), {hostRoot: gui});
