const {expect} = require('@playwright/test');
const {createHash} = require('node:crypto');
const {readFile} = require('node:fs/promises');

// The catalog the add screen reads, answered from fixtures so no test reaches the network.
const catalogURL = 'https://kubohiroya.github.io/turbowarp-plus-packages/extensions-v1.json';

// A catalog extension is trusted like TurboWarp's own gallery, so it always runs without the
// sandbox and the screen states that instead of asking. What the author chooses is how it loads,
// spelled the same way by the screen and the manifest.
function fixture(id, distribution, replacements?: readonly string[]) {
    const declaration = replacements ? `replacesPaletteGroups: ${JSON.stringify(replacements)}, ` : '';
    const source = `// Name: ${id}\n// ID: ${id}\n// Version: 1.0.0\n// Unsandboxed: optional\n// License: MIT\n
(function(Scratch) {
 const execution = Scratch.extensions.unsandboxed ? 'unsandboxed' : 'sandboxed';
 const vmAccess = typeof Scratch.vm !== 'undefined';
 if (Scratch.extensions.unsandboxed) {
  globalThis.__catalogAuthoringRuns = globalThis.__catalogAuthoringRuns || {};
  globalThis.__catalogAuthoringRuns['${id}'] = (globalThis.__catalogAuthoringRuns['${id}'] || 0) + 1;
 }
 Scratch.extensions.register({
  getInfo() { return {id: '${id}', name: '${id}', ${declaration}blocks: [
   {opcode: 'value', blockType: Scratch.BlockType.REPORTER, text: '${id} mode'}
  ]}; },
  value() { return execution + ':' + (vmAccess ? 'vm' : 'no-vm'); }
 });
})(Scratch);\n`;
    const bytes = Buffer.from(source);
    return {id, distribution, bytes, sha256: createHash('sha256').update(bytes).digest('hex'),
        url: `https://catalog-authoring.invalid/${id}.js`};
}
const specifications = [
    fixture('catembeddedfile', 'embedded-file'),
    fixture('catembeddeddata', 'embedded-data'),
    fixture('catremotecacheable', 'remote-cacheable'),
    fixture('catremotenoncacheable', 'remote-non-cacheable')
];

/**
 * Answer the catalog, the official gallery's metadata and every fixture's code from memory.
 * @returns {Map<string, number>} How many times each fixture's code was fetched, by ID.
 */
async function installFixtures(context, specs = specifications) {
    const fetched = new Map(specs.map(spec => [spec.id, 0]));
    await context.route(catalogURL, route => route.fulfill({json: {schemaVersion: 1,
        extensions: specs.map(spec => ({id: spec.id, name: spec.id, version: '1.0.0', url: spec.url,
            sha256: spec.sha256, dependencies: [], unsandboxed: 'optional',
            description: 'Catalog authoring browser fixture', license: 'MIT'}))},
        headers: {'access-control-allow-origin': '*'}}));
    await context.route('https://extensions.turbowarp.org/generated-metadata/extensions-v0.json',
        route => route.fulfill({json: {extensions: []}, headers: {'access-control-allow-origin': '*'}}));
    for (const spec of specs) {
        await context.route(spec.url, route => {
            fetched.set(spec.id, fetched.get(spec.id) + 1);
            return route.fulfill({body: spec.bytes,
                headers: {'content-type': 'application/javascript', 'access-control-allow-origin': '*'}});
        });
    }
    return fetched;
}

const selection = page => page.locator('.twextsec-review');
const row = (page, spec) => selection(page).locator(`.twextsec-row[data-key="${spec.id}"]`);
const form = (page, spec, distribution = spec.distribution) =>
    row(page, spec).locator(`input[name="loading-${spec.id}"][value="${distribution}"]`);

// The menu labels are the GUI's. The tests run in Japanese unless they name the English label.
async function openExtensionSettings(page, fileLabel) {
    await page.getByText(fileLabel, {exact: true}).click();
    await page.getByRole('button', {name: fileLabel === 'File' ? 'Project Settings' : '作品の設定', exact: true}).click();
    await page.getByRole('button', {name: fileLabel === 'File' ? 'Extensions…' : '機能拡張…', exact: true}).click();
}

// Fixtures with no extension blocks require explicit opt-in before the project is saved.
async function includeUnusedExtensions(page, fileLabel = 'ファイル') {
    await openExtensionSettings(page, fileLabel);
    const dialog = page.getByRole('dialog').filter({has: page.getByTestId('include-unused-extensions')});
    await dialog.getByTestId('include-unused-extensions').check();
    await dialog.getByRole('button', {name: fileLabel === 'File' ? 'Apply' : '適用', exact: true}).click();
    await expect(dialog).toHaveCount(0);
}

async function openExtensionLibrary(page, fileLabel = 'ファイル', addLabel = '機能拡張の追加') {
    await openExtensionSettings(page, fileLabel);
    await page.getByRole('button', {name: addLabel, exact: true}).click();
}

async function openCatalog(page, count = specifications.length, fileLabel, addLabel) {
    await openExtensionLibrary(page, fileLabel, addLabel);
    await page.getByText('TurboWarp Plus', {exact: true}).click();
    await expect(selection(page)).toBeVisible();
    await expect(selection(page).locator('.twextsec-row')).toHaveCount(count);
}

// A copy that was downloaded cannot be opened from here, so a message says how, over the project that stays open.
async function dismissDownloadNotice(page) {
    const notice = page.getByRole('dialog', {name: 'コピーのダウンロードを開始しました', exact: true});
    await expect(notice).toContainText('元の作品を開いたままにします。');
    await notice.getByRole('button', {name: 'OK', exact: true}).click();
    await expect(notice).toHaveCount(0);
}

async function saveSB3(page) {
    await page.getByText('ファイル', {exact: true}).click();
    const downloading = page.waitForEvent('download');
    await page.getByRole('button', {name: 'プロジェクトのコピーを保存…', exact: true}).click();
    await page.getByRole('dialog', {name: 'プロジェクトのコピーを保存'}).getByRole('button', {name: '保存', exact: true}).click();
    const bytes = await readFile(await (await downloading).path());
    await dismissDownloadNotice(page);
    return bytes;
}

async function reopenSB3(page, bytes, name = 'catalog-authored.sb3') {
    await page.getByText('ファイル', {exact: true}).click();
    // The editor keeps the original project open and sends the picked file to another tab.
    // The child deliberately drops window.opener, so wait on the browser context.
    const opened = page.context().waitForEvent('page');
    const choosing = page.waitForEvent('filechooser');
    await page.getByText('SB3ファイルを開く…', {exact: true}).click();
    await (await choosing).setFiles({name, mimeType: 'application/octet-stream', buffer: bytes});
    return opened;
}

module.exports = {catalogURL, fixture, specifications, installFixtures, selection, row, form, openExtensionLibrary, openCatalog,
    includeUnusedExtensions, dismissDownloadNotice, saveSB3, reopenSB3};
