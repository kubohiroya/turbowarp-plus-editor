const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {createRequire} = require('node:module');
const {execFileSync} = require('node:child_process');
const gui = process.env.E2E_GUI_ROOT;
const packager = process.env.TW_PLUS_PACKAGER_ROOT;
if (!gui || !path.isAbsolute(gui) || !packager || !path.isAbsolute(packager)) {
    throw new Error('Absolute E2E_GUI_ROOT and TW_PLUS_PACKAGER_ROOT checkouts are required');
}
const revision = execFileSync('git', ['rev-parse', 'HEAD'], {cwd: packager, encoding: 'utf8'}).trim();
if (revision !== 'd690225b9f326c98be617a51c7c65f76758048ee') throw new Error('Unexpected Packager source revision');
if (execFileSync('git', ['status', '--porcelain', '--untracked-files=all', '--', 'src', 'webpack.config.js'], {cwd: packager, encoding: 'utf8'}).trim()) {
    throw new Error('Packager source checkout must be clean');
}
const hostRequire = createRequire(path.join(gui, 'package.json'));
const webpack = hostRequire('webpack');
const {usesWebpack5, withoutNodeFs, cssModuleOptions, inlineFiles, writeAssets} = require('./host-webpack.cts');
const webpack5 = usesWebpack5(hostRequire);
const vmRoot = path.dirname(hostRequire.resolve('scratch-vm/package.json'));
const vmSource = fs.realpathSync(path.join(vmRoot, 'src'));
const vm = fs.readFileSync(path.join(vmRoot, 'src/virtual-machine.js'), 'utf8');
if (!vm.includes('getHostParts ()')) throw new Error('The VM must expose its host parts');
const output = path.resolve(process.env.TW_PLUS_SCAFFOLDING_ROOT || '.host/issue-4-artifacts/scaffolding');
// The upstream inline worker loader resolves its real worker-loader at execution time.
process.env.NODE_PATH = [path.join(gui, 'node_modules'), path.resolve('node_modules'), process.env.NODE_PATH || ''].filter(Boolean).join(path.delimiter);
require('node:module').Module._initPaths();
const buildId = createHash('sha256').update(revision).update(vm).digest('hex');
class BuildIdPlugin {
    apply(compiler) {
        writeAssets(webpack, compiler, 'PlusScaffoldingBuildId', assets => Object.fromEntries(
            Object.entries<any>(assets).filter(([name]) => name.endsWith('.js'))
                .map(([name, asset]) => [name, `${asset.source().toString()}\n// ${buildId} =^..^=`])));
    }
}
const config = {
    mode: 'production', devtool: false, context: packager,
    entry: {'scaffolding-full': path.join(packager, 'src/scaffolding/export.js'), addons: path.join(packager, 'src/addons/index.js')},
    // The bundle runs inline in a page, where webpack 5 cannot derive a public path from the script's URL.
    output: {path: output, filename: '[name].js', publicPath: ''},
    optimization: {minimize: false},
    ...withoutNodeFs(webpack5, {modules: [path.join(gui, 'node_modules'), path.resolve('node_modules'), 'node_modules'], alias: {
        'scratch-vm$': path.join(vmRoot, 'src/index.js'),
        'check.svg$': path.join(packager, 'src/scaffolding/check.svg'),
        // Packager's copy needs a polyfill the webpack 5 GUI does not install; that GUI brings its own copy.
        'text-encoding$': webpack5 ? path.join(gui, 'src/lib/tw-text-encoder.js') :
            path.join(packager, 'src/scaffolding/text-encoding'),
        'htmlparser2$': path.join(packager, 'src/scaffolding/htmlparser2'),
        'scratch-translate-extension-languages$': path.join(packager, 'src/scaffolding/scratch-translate-extension-languages/languages.json'),
        'scratch-parser$': path.join(packager, 'src/scaffolding/scratch-parser')
    }}),
    // Packager's wrapper forces worker-loader 2 to inline. The webpack 5 GUI has worker-loader 3, whose
    // options differ, and its storage package already asks for an inline worker by itself.
    resolveLoader: {modules: [...(webpack5 ? [] : [path.join(packager, 'src/build/inline-worker-loader')]), path.join(gui, 'node_modules'), 'node_modules']},
    module: {rules: [
        // The renderer of the webpack 5 GUI imports its shaders as `./sprite.vert?raw`.
        ...(webpack5 ? [{resourceQuery: /raw/, type: 'asset/source'}] : []),
        {test: /\.jsx?$/, include: [path.join(packager, 'src'), vmSource, /node_modules[\\/]scratch-[^\\/]+[\\/]src/],
            loader: hostRequire.resolve('babel-loader'), options: {babelrc: false, configFile: false,
                presets: [[hostRequire.resolve('@babel/preset-env'), {targets: {ie: '11'}, modules: false}]]}},
        inlineFiles(hostRequire, /\.(svg|png|mp3|woff2)$/i),
        {test: /\.css$/i, use: [hostRequire.resolve('style-loader'), {loader: hostRequire.resolve('css-loader'),
            options: cssModuleOptions(webpack5, 'sc-[local]')}]}
    ]},
    // Packager's project parser reads Node's Buffer, which webpack 4 supplied without being asked.
    plugins: [new BuildIdPlugin(), ...(webpack5 ? [new webpack.ProvidePlugin(
        {Buffer: [createRequire(path.resolve('package.json')).resolve('buffer/'), 'Buffer']})] : [])]
};
webpack(config, (error, stats) => {
    if (error || stats.hasErrors()) {
        console.error(error || stats.toString({all: false, errors: true}));
        process.exitCode = 1;
        return;
    }
    fs.copyFileSync(path.join(output, 'scaffolding-full.js'), path.join(output, 'scaffolding-min.js'));
    const sourceHashes = {};
    for (const name of ['scaffolding-full.js', 'scaffolding-min.js', 'addons.js']) {
        sourceHashes[name] = createHash('sha256').update(fs.readFileSync(path.join(output, name))).digest('hex');
    }
    fs.writeFileSync(path.join(output, 'build-info.json'), `${JSON.stringify({packagerRevision: revision,
        vmVersion: hostRequire('scratch-vm/package.json').version, vmSha256: createHash('sha256').update(vm).digest('hex'),
        buildId, sourceHashes}, null, 2)}\n`);
    console.log(output);
});
