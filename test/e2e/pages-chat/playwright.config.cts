const {defineConfig} = require('@playwright/test');
const path = require('node:path');

const baseURL = process.env.E2E_BASE_URL;
if (baseURL !== 'https://kubohiroya.github.io/turbowarp-plus-editor/' ||
    !/^[a-f0-9]{40}$/.test(process.env.E2E_EXPECT_SITE_REVISION ?? '')) {
    throw new Error('Set E2E_BASE_URL to the Plus Editor Pages root and E2E_EXPECT_SITE_REVISION to the deployed SHA.');
}

module.exports = defineConfig({
    testDir: __dirname,
    testMatch: 'chat.spec.cts',
    outputDir: path.resolve(__dirname, '../../../test-results/pages-chat'),
    reporter: 'list',
    workers: 1,
    retries: 0,
    timeout: 180_000,
    expect: {timeout: 20_000},
    forbidOnly: true,
    // The invitation URL contains the room key. Never capture it in test artifacts.
    preserveOutput: 'never',
    use: {
        launchOptions: {args: ['--use-fake-device-for-media-stream']},
        baseURL, headless: true, locale: 'ja-JP', viewport: {width: 1540, height: 1000},
        actionTimeout: 20_000, navigationTimeout: 45_000, trace: 'off', screenshot: 'off', video: 'off'
    }
});
