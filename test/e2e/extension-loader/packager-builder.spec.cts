const {test, expect} = require('./fixtures.cts');
const {createHash} = require('node:crypto');
const {mkdtemp, readFile, rm} = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const Zip = require('@turbowarp/jszip');
const {project, digest} = require('./project.cts');

test('local Packager asks permission, downloads one HTML and executes it offline only after approval, asking again each time it is opened', async ({page, context}) => {
    const directory = await mkdtemp(path.join(os.tmpdir(), 'tw-plus-package-e2e-'));
    try {
        await page.goto('plus-packager.html');
        await page.getByTestId('plus-package-file').setInputFiles({name: 'Plus fixture.sb3', mimeType: 'application/x.scratch.sb3', buffer: await project()});
        await expect(page.getByTestId('plus-package-generate')).toBeEnabled();
        await page.getByTestId('plus-package-generate').click();
        await expect(page.getByTestId('plus-package-status')).toContainText('確認してください');
        await expect(page.getByTestId('tw-plus-permission')).toHaveCount(0);
        await page.getByTestId('plus-package-resources').check();
        await page.getByTestId('plus-package-generate').click();
        await expect(page.getByTestId('tw-plus-permission')).toBeVisible();
        const waitCursor = page.locator('style[data-tw-plus-wait-cursor]');
        await expect(waitCursor).toHaveAttribute('media', 'not all');
        await expect(page.getByTestId('tw-plus-permission').locator('[data-field="sha256"]')).toHaveText(digest);
        await page.getByTestId('tw-plus-allow').click();
        await expect(page.getByTestId('plus-package-download')).toBeVisible();
        await expect(waitCursor).toHaveCount(0);
        await expect(page.getByTestId('plus-package-status'))
            .toHaveText('HTMLを生成しました。カタログにない拡張があるので、開くたびに、その拡張を許可するか確認します。');
        expect(await page.evaluate(() => globalThis.__plusFixtureStarted || 0)).toBe(0);
        const downloading = page.waitForEvent('download');
        await page.getByTestId('plus-package-download').click();
        const download = await downloading;
        const output = path.join(directory, 'package.html');
        await download.saveAs(output);
        await context.setOffline(true);
        const packaged = await context.newPage();
        const external = [];
        packaged.on('request', request => {
            if (/^https?:/.test(request.url())) external.push(request.url());
        });
        await packaged.goto(pathToFileURL(output).href);
        await expect(packaged.getByTestId('tw-plus-permission')).toBeVisible();
        expect(await packaged.evaluate(() => globalThis.__plusFixtureStarted || 0)).toBe(0);
        await packaged.getByTestId('tw-plus-allow').click();
        await expect.poll(() => packaged.evaluate(() => globalThis.__plusFixtureStarted || 0)).toBe(1);
        expect(await packaged.evaluate(() => vm.extensionManager.isExtensionLoaded('plusfixture'))).toBe(true);
        expect(await packaged.evaluate(() => vm.runtime._primitives.plusfixture_value())).toBe('verified VM');
        await expect(packaged.locator('#error')).toBeHidden();
        expect(external).toEqual([]);
        await packaged.close();
        // The approval lasts only while the page is open, so opening the HTML again asks again.
        const reopened = await context.newPage();
        await reopened.goto(pathToFileURL(output).href);
        await expect(reopened.getByTestId('tw-plus-permission')).toBeVisible();
        expect(await reopened.evaluate(() => globalThis.__plusFixtureStarted || 0)).toBe(0);
        await reopened.close();
    } finally {
        await context.setOffline(false);
        await rm(directory, {recursive: true, force: true});
    }
});

test('a project that mixes a Plus, an included and a custom extension runs offline from one HTML', async ({page, context}) => {
    const directory = await mkdtemp(path.join(os.tmpdir(), 'tw-plus-package-mixed-e2e-'));
    const address = 'https://custom-fixture.invalid/custom.js';
    const code = `Scratch.extensions.register({getInfo(){return {id:'customfixture',name:'Custom fixture',
        blocks:[{opcode:'value',blockType:Scratch.BlockType.REPORTER,text:'custom'}]};},value(){return 'custom VM';}});`;
    await context.route(address, route => route.fulfill({contentType: 'text/javascript',
        headers: {'Access-Control-Allow-Origin': '*'}, body: code}));
    // Each extension's reporter goes into a variable, so the packaged project shows what its blocks return.
    const opcodes = ['plusfixture_value', 'customfixture_value', 'plusstage_width'];
    const block = {next: null, parent: null, inputs: {}, fields: {}, shadow: false, topLevel: false};
    const stageBlocks = {start: {...block, opcode: 'event_whenflagclicked', next: 'set0', topLevel: true, x: 0, y: 0}};
    opcodes.forEach((opcode, index) => {
        stageBlocks[`set${index}`] = {...block, opcode: 'data_setvariableto', parent: index ? `set${index - 1}` : 'start',
            next: opcodes[index + 1] ? `set${index + 1}` : null, inputs: {VALUE: [3, `value${index}`, [10, '']]},
            fields: {VARIABLE: [opcode, opcode]}};
        stageBlocks[`value${index}`] = {...block, opcode, parent: `set${index}`};
    });
    try {
        await page.goto('plus-packager.html');
        await page.getByTestId('plus-package-file').setInputFiles({name: 'Mixed.sb3', mimeType: 'application/x.scratch.sb3',
            buffer: await project({stageBlocks, extensionURLs: {customfixture: address},
                stageVariables: Object.fromEntries(opcodes.map(opcode => [opcode, [opcode, '']]))})});
        await page.getByTestId('plus-package-resources').check();
        await page.getByTestId('plus-package-generate').click();
        const allowBoth = async target => {
            for (const id of ['plusfixture', 'customfixture']) {
                await expect(target.getByTestId('tw-plus-permission')).toContainText(id);
                await target.getByTestId('tw-plus-allow').click();
            }
        };
        await allowBoth(page);
        const downloading = page.waitForEvent('download');
        await page.getByTestId('plus-package-download').click();
        const output = path.join(directory, 'mixed.html');
        await (await downloading).saveAs(output);
        await context.setOffline(true);
        const packaged = await context.newPage();
        await packaged.goto(pathToFileURL(output).href);
        await allowBoth(packaged);
        await expect.poll(() => packaged.evaluate(() => vm.runtime.targets.length)).toBe(1);
        await packaged.evaluate(() => { vm.start(); vm.greenFlag(); });
        await expect.poll(() => packaged.evaluate(ids => ids.map(id => vm.runtime.getTargetForStage().variables[id].value), opcodes))
            .toEqual(['verified VM', 'custom VM', 480]);
        await expect(packaged.locator('#error')).toBeHidden();
    } finally {
        await context.setOffline(false);
        await rm(directory, {recursive: true, force: true});
    }
});

test('the settings chosen on the page go into the HTML, over those the project carries', async ({page, context}) => {
    const directory = await mkdtemp(path.join(os.tmpdir(), 'tw-plus-package-settings-e2e-'));
    try {
        await page.goto('plus-packager.html');
        await page.getByTestId('plus-package-file').setInputFiles({name: 'Settings.sb3', mimeType: 'application/x.scratch.sb3',
            buffer: await project({stageComments: {config: {blockId: null, x: 0, y: 0, width: 300, height: 200, minimized: false,
                text: 'Configuration\n{"framerate":60,"width":640} // _twconfig_'}}})});
        await expect(page.getByTestId('plus-package-runtime')).toContainText('640×360');
        const settings = page.getByTestId('plus-package-settings');
        await settings.locator('summary').click();
        await expect(settings.locator('[name="framerate"]')).toHaveValue('60');
        await settings.locator('[name="framerate"]').fill('20');
        await settings.locator('[name="width"]').fill('600');
        await settings.locator('[name="fullscreen"]').check();
        await page.getByTestId('plus-package-resources').check();
        await page.getByTestId('plus-package-generate').click();
        await page.getByTestId('tw-plus-allow').click();
        const downloading = page.waitForEvent('download');
        await page.getByTestId('plus-package-download').click();
        const output = path.join(directory, 'settings.html');
        await (await downloading).saveAs(output);
        await context.setOffline(true);
        const packaged = await context.newPage();
        await packaged.goto(pathToFileURL(output).href);
        await packaged.getByTestId('tw-plus-allow').click();
        await expect(packaged.locator('#launch')).toBeVisible();
        expect(await packaged.evaluate(() => [vm.runtime.stageWidth, vm.runtime.stageHeight, vm.runtime.frameLoop.framerate]))
            .toEqual([600, 360, 20]);
        await packaged.locator('#launch').click();
        // The panel of checked extensions must not cover the button.
        await packaged.locator('.standalone-fullscreen-button').click();
        await expect.poll(() => packaged.evaluate(() => Boolean(document.fullscreenElement))).toBe(true);
    } finally {
        await context.setOffline(false);
        await rm(directory, {recursive: true, force: true});
    }
});

test('a ZIP runs from a web server, reaching only the address its author named and its recipient allowed', async ({page, context}) => {
    // Playwright answers for both sites, so the policy of the page is all that can refuse a request.
    const site = 'https://packaged-project.invalid/';
    const code = Buffer.from(`Scratch.extensions.register({
        getInfo(){return {id:'plusfixture',name:'Network',blocks:[{opcode:'value',blockType:'reporter',text:'value'}]};},
        value(){return '';}
    });`);
    await page.goto('plus-packager.html');
    await page.getByTestId('plus-package-file').setInputFiles({name: 'Network.sb3', mimeType: 'application/x.scratch.sb3',
        buffer: await project({code, sha256: createHash('sha256').update(code).digest('hex')})});
    await page.getByTestId('plus-package-format').selectOption('zip');
    await page.getByTestId('plus-package-settings').locator('summary').click();
    await page.getByTestId('plus-package-settings').locator('[name="network"]').fill('https://api.invalid');
    await page.getByTestId('plus-package-resources').check();
    await page.getByTestId('plus-package-generate').click();
    await page.getByTestId('tw-plus-allow').click();
    const downloading = page.waitForEvent('download');
    await page.getByTestId('plus-package-download').click();
    const download = await downloading;
    expect(download.suggestedFilename()).toBe('Network.zip');
    const archive = await Zip.loadAsync(await readFile(await download.path()));
    await context.route(/^https:\/\/(?:api|other)\.invalid\//, route =>
        route.fulfill({headers: {'access-control-allow-origin': '*'}, body: 'answer'}));
    await context.route(`${site}**`, async route => {
        const entry = archive.file(new URL(route.request().url()).pathname.slice(1) || 'index.html');
        if (!entry) return route.fulfill({status: 404});
        return route.fulfill({contentType: entry.name.endsWith('.html') ? 'text/html' : entry.name.endsWith('.js') ? 'text/javascript' : 'application/zip',
            body: await entry.async('nodebuffer')});
    });
    for (const [choice, expected] of [['allow', ['answer', 'refused', 'refused']], ['deny', ['refused', 'refused', 'refused']]]) {
        const packaged = await context.newPage();
        await packaged.goto(site);
        await expect(packaged.getByTestId('tw-plus-network')).toContainText('https://api.invalid');
        await packaged.getByTestId(`tw-plus-network-${choice}`).click();
        await packaged.getByTestId('tw-plus-allow').click();
        await expect(packaged.locator('#launch')).toBeVisible();
        expect(await packaged.evaluate(addresses => Promise.all(addresses.map(address =>
            fetch(address).then(response => response.text(), () => 'refused'))),
        ['https://api.invalid/', 'https://other.invalid/', `${site}project.zip`])).toEqual(expected);
        await packaged.close();
    }
});
