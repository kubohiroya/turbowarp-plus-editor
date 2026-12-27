const fs = require('node:fs');
const path = require('node:path');
const {createRequire} = require('node:module');
const {execFileSync} = require('node:child_process');
const {createHash} = require('node:crypto');
const gui = process.env.E2E_GUI_ROOT;
const packager = process.env.TW_PLUS_PACKAGER_ROOT;
if (!gui || !path.isAbsolute(gui) || !packager || !path.isAbsolute(packager)) {
    throw new Error('Absolute E2E_GUI_ROOT and TW_PLUS_PACKAGER_ROOT checkouts are required');
}
const expected = 'd690225b9f326c98be617a51c7c65f76758048ee';
if (execFileSync('git', ['rev-parse', 'HEAD'], {cwd: packager, encoding: 'utf8'}).trim() !== expected) {
    throw new Error('Packager source differs from the reviewed fixed revision');
}
if (execFileSync('git', ['status', '--porcelain', '--untracked-files=all', '--', 'src', 'webpack.config.js'], {cwd: packager, encoding: 'utf8'}).trim()) {
    throw new Error('Packager source checkout must be clean');
}
// The builder trusts the same catalog as the Editor; only the explicit preview build replaces it.
const localCatalogFile = process.env.TW_PLUS_LOCAL_CATALOG_INPUT;
let localCatalog = null;
if (localCatalogFile) {
    if (!path.isAbsolute(localCatalogFile) || process.env.TW_PLUS_CATALOG_PREVIEW !== '1') {
        throw new Error('Local catalog input is supported only by the explicit preview build');
    }
    localCatalog = JSON.parse(fs.readFileSync(localCatalogFile, 'utf8'));
}
const hostRequire = createRequire(path.join(gui, 'package.json'));
const vmSource = fs.realpathSync(path.join(path.dirname(hostRequire.resolve('scratch-vm/package.json')), 'src'));
const rootRequire = createRequire(path.resolve('package.json'));
const webpack = hostRequire('webpack');
const {usesWebpack5, withoutNodeFs, inlineFiles} = require('./host-webpack.cts');
const webpack5 = usesWebpack5(hostRequire);
// Packager's SHA-256 fallback needs Node's Buffer, which webpack 4 supplied without being asked.
const bufferEntry = rootRequire.resolve('buffer/');
// This repository's copy: the GUI no longer depends on the Loader at all. The helper's babel rule
// covers exactly that copy, so the alias below pins resolution to it — the host's module path is
// searched first, and a stale copy there would be bundled untranspiled.
const {withExtensionLoaderWebpack4} = rootRequire('@kubohiroya/turbowarp-extension-loader/webpack4');
// The package does not export its own package.json, so its root is read from its built entry.
const loaderRoot = path.resolve(path.dirname(rootRequire.resolve('@kubohiroya/turbowarp-extension-loader')), '..');
const published = path.dirname(rootRequire.resolve('@turbowarp/packager/package.json'));
if (rootRequire('@turbowarp/packager/package.json').version !== '3.14.0') throw new Error('Packager 3.14.0 is required');
const scaffoldRoot = path.resolve(process.env.TW_PLUS_SCAFFOLDING_ROOT || '.host/issue-4-artifacts/scaffolding');
const scaffoldInfo = JSON.parse(fs.readFileSync(path.join(scaffoldRoot, 'build-info.json'), 'utf8'));
const vm = fs.readFileSync(hostRequire.resolve('scratch-vm/src/virtual-machine.js'));
if (scaffoldInfo.packagerRevision !== expected || scaffoldInfo.vmSha256 !== createHash('sha256').update(vm).digest('hex')) {
    throw new Error('Scaffolding source does not match the host VM');
}
const scaffold = fs.readFileSync(path.join(scaffoldRoot, 'scaffolding-full.js'), 'utf8');
const buildId = /\/\/ ([a-f0-9]+) =\^\.\.\^=$/.exec(scaffold)?.[1];
if (!buildId) throw new Error('Published scaffolding has no build ID');
const output = path.join(gui, 'build');
const runtime = fs.readFileSync(path.resolve(process.env.TW_PLUS_RUNTIME_OUTPUT || '.host/issue-4-artifacts/extension-runtime.js'), 'utf8');
const assets = {};
for (const [name, file] of Object.entries({scaffolding: 'scaffolding-full.js', 'scaffolding-min': 'scaffolding-min.js', addons: 'addons.js'})) {
    assets[name] = fs.readFileSync(path.join(scaffoldRoot, file), 'utf8');
    if (createHash('sha256').update(assets[name]).digest('hex') !== scaffoldInfo.sourceHashes[file]) {
        throw new Error(`Patched scaffolding digest mismatch: ${file}`);
    }
}
// The built-in extensions a built HTML registers (site/extension-host/builtins.ts). Webpack 4 does not
// read package exports, and the actor-state modules need the transpilation below.
const actorStateEntry = rootRequire.resolve('@kubohiroya/turbowarp-plus-editor-actor-state');
const guideExtensionEntry = rootRequire.resolve('@kubohiroya/turbowarp-plus-editor-guide/extension');
// The YAML reader the actor-state blocks use is published as ES2022 modules.
const yamlSource = require('./package-exports.cts').packageDirectory(createRequire(actorStateEntry), 'yaml');
const config = withExtensionLoaderWebpack4({
    mode: 'production', context: gui,
    entry: path.resolve('site/packager/page.ts'),
    output: {path: output, filename: 'plus-packager.js'},
    optimization: {minimize: false},
    ...withoutNodeFs(webpack5, {modules: [path.join(gui, 'node_modules'), path.resolve('node_modules'), 'node_modules'],
        alias: {'@turbowarp/packager-web$': path.join(packager, 'src/packager/web/export.js'),
            '@kubohiroya/turbowarp-extension-loader': loaderRoot,
            '@kubohiroya/turbowarp-plus-editor-workbench/busy-cursor$': rootRequire.resolve('@kubohiroya/turbowarp-plus-editor-workbench/busy-cursor'),
            '@kubohiroya/turbowarp-plus-editor-actor-state$': actorStateEntry,
            '@kubohiroya/turbowarp-plus-editor-guide/extension$': guideExtensionEntry,
            // Packager's macOS icon writer needs more of Node. This page writes HTML only, so leave it out.
            ...(webpack5 ? {'@fiahfy/icns$': false} : {})}}, {buffer: bufferEntry}),
    module: {rules: [
        {test: /\.tsx?$/, include: [path.resolve('site')],
            loader: path.join(__dirname, 'transpile-local-typescript.cts')},

        {test: /\.js$/, include: [path.join(gui, 'src'), path.join(packager, 'src'), vmSource,
            path.resolve('site'), path.dirname(rootRequire.resolve('@kubohiroya/turbowarp-sb3-save-format/package.json')),
            path.dirname(rootRequire.resolve('@kubohiroya/turbowarp-plus-editor-workbench/busy-cursor')), path.dirname(actorStateEntry), yamlSource],
            loader: hostRequire.resolve('babel-loader'), options: {babelrc: false, configFile: false,
                presets: [[hostRequire.resolve('@babel/preset-env'), {targets: {ie: '11'}, modules: false}]]}},
        inlineFiles(hostRequire, /\.png$/)
    ]},
    plugins: [new webpack.DefinePlugin({'process.env.SCAFFOLDING_BUILD_ID': JSON.stringify(buildId),
        '__TW_PLUS_PACKAGER_ASSETS__': JSON.stringify(assets), '__TW_PLUS_EXTENSION_RUNTIME__': JSON.stringify(runtime),
        '__TW_PLUS_LOCAL_CATALOG__': JSON.stringify(localCatalog)}),
        ...(webpack5 ? [new webpack.ProvidePlugin({Buffer: [bufferEntry, 'Buffer']})] : []),
        new webpack.optimize.LimitChunkCountPlugin({maxChunks: 1})]
}, {hostRoot: gui});
const {installPackageExports} = require('./package-exports.cts');
installPackageExports(config, rootRequire, [
    '@kubohiroya/turbowarp-extension-loader', '@kubohiroya/turbowarp-extension-security-dialog',
    '@kubohiroya/turbowarp-sb3-save-format', '@kubohiroya/turbowarp-plus-editor-workbench'
]);
webpack(config, (error, stats) => {
    if (error || stats.hasErrors()) {
        console.error(error || stats.toString({all: false, errors: true}));
        process.exitCode = 1;
        return;
    }
    fs.copyFileSync(path.resolve('site/plus-packager.html'), path.join(output, 'plus-packager.html'));
    console.log(path.join(output, 'plus-packager.html'));
});
