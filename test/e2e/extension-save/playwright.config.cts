const path = require('node:path');
const {readPinsSync} = require('../../../scripts/site/locked-pins.cts');
const pins = readPinsSync();
process.env.E2E_EXPECT_GUI_REVISION = pins.guiRevision;
process.env.E2E_EXPECT_CORE_REVISION = pins.coreRevision;
const config = require('../extension-loader/playwright.config.cts');
const outputDir = path.resolve(__dirname, '../../../test-results/extension-save');

module.exports = {
    ...config,
    testDir: __dirname,
    outputDir,
    reporter: [['list'], ['json', {outputFile: path.join(outputDir, 'results.json')}]],
    timeout: 120_000,
    // Every scenario has its own browser context and only reads the site, so they can run side by side.
    fullyParallel: true,
    workers: 3,
    use: {...config.use, actionTimeout: 20_000, viewport: {width: 1540, height: 980}, screenshot: 'only-on-failure'}
};
