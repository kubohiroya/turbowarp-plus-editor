// The site is built with the webpack the pinned GUI installs. The upstream GUI moved from webpack 4 to 5,
// so what differs between the two is decided here; every other setting is shared. Once no pin uses
// webpack 4 any more, keep the webpack 5 side and remove this module.

/** Whether the GUI that `hostRequire` resolves from builds with webpack 5. */
const usesWebpack5 = (hostRequire: NodeJS.Require): boolean =>
    Number.parseInt(hostRequire('webpack/package.json').version, 10) >= 5;

/**
 * Leave Node's `fs` empty in a browser bundle. Webpack 4 filled in Node's other modules by itself; under
 * webpack 5 a bundle that uses some names them in `fallback`.
 */
const withoutNodeFs = (webpack5: boolean, resolve: Record<string, unknown>, fallback: Record<string, string> = {}) =>
    webpack5 ? {resolve: {...resolve, fallback: {...fallback, fs: false}}} : {resolve, node: {fs: 'empty'}};

/** css-loader options for a CSS module with fixed class names, imported as one default object. */
const cssModuleOptions = (webpack5: boolean, localIdentName: string) => webpack5 ?
    {modules: {localIdentName, namedExport: false, exportLocalsConvention: 'camelCase'}} :
    {modules: true, localIdentName, camelCase: true};

/**
 * A rule that turns matching files into data URLs. Under webpack 5 it has to be an asset module: url-loader
 * would also rewrite the files css-loader requests, and those are then emitted with the wrong content.
 */
const inlineFiles = (hostRequire: NodeJS.Require, test: RegExp) => usesWebpack5(hostRequire) ?
    {test, type: 'asset/inline'} :
    {test, loader: hostRequire.resolve('url-loader'), options: {limit: true, esModule: false}};

type Asset = {source: () => string | Buffer};
/** Write the files `contents` returns, by name, once the build's other assets are ready. */
const writeAssets = (webpack, compiler, name: string, contents: (assets: Record<string, Asset>) => Record<string, string>) => {
    if (webpack.sources) {
        compiler.hooks.thisCompilation.tap(name, compilation => compilation.hooks.processAssets.tap(
            {name, stage: webpack.Compilation.PROCESS_ASSETS_STAGE_REPORT}, assets => {
                for (const [file, content] of Object.entries(contents(assets))) {
                    const source = new webpack.sources.RawSource(content);
                    if (compilation.getAsset(file)) compilation.updateAsset(file, source);
                    else compilation.emitAsset(file, source);
                }
            }));
        return;
    }
    compiler.hooks.emit.tap(name, compilation => {
        for (const [file, content] of Object.entries(contents(compilation.assets))) {
            compilation.assets[file] = {source: () => content, size: () => Buffer.byteLength(content)};
        }
    });
};

module.exports = {usesWebpack5, withoutNodeFs, cssModuleOptions, inlineFiles, writeAssets};
