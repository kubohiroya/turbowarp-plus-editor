const {test, expect} = require('./fixtures.cts');
const {dismissDownloadNotice} = require('./catalog.cts');
const Zip = require('@turbowarp/jszip');
const {readFile} = require('node:fs/promises');
const path = require('node:path');

const fileMenu = page => page.getByText('ファイル', {exact: true});
const menuItem = (page, name) => page.getByRole('button', {name, exact: true});
const saveDialog = page => page.getByRole('dialog', {name: 'プロジェクトを保存', exact: true});
const copyDialog = page => page.getByRole('dialog', {name: 'プロジェクトのコピーを保存', exact: true});

async function openEditor(page) {
    await page.goto('editor.html?lang=ja&twPlusStandardLayout=1');
    await page.waitForFunction(() => globalThis.vm?.runtime?.targets?.length > 0);
}

test('Save Project without a target assigns the overwrite destination, and Save a Copy keeps it', async ({page}) => {
    await page.addInitScript(() => {
        globalThis.fileWorkflow = {writes: [], picks: [], cancel: false};
        window.showSaveFilePicker = async options => {
            const state = globalThis.fileWorkflow;
            state.picks.push(options.suggestedName);
            if (state.cancel) throw new DOMException('Cancelled', 'AbortError');
            return {
                name: options.suggestedName,
                async createWritable() {
                    const parts = [];
                    return {
                        write(chunk) {parts.push(chunk);},
                        close() {state.writes.push({name: options.suggestedName, blob: new Blob(parts)});},
                        abort() {}
                    };
                }
            };
        };
    });
    await openEditor(page);
    await fileMenu(page).click();
    const ordered = ['新しいプロジェクトを作成…', 'プロジェクト一覧…', 'SB3ファイルを開く…', '別の場所から開く',
        'プロジェクトを保存', 'プロジェクトのコピーを保存…', '書き出し・公開', '作品の設定', '復元ポイント'];
    const menu = page.getByRole('list').filter({has: menuItem(page, ordered[0])});
    const labels = await menu.getByRole('button').evaluateAll(buttons => buttons.map(button => {
        const label = button.cloneNode(true);
        label.querySelector('kbd')?.remove();
        return label.textContent;
    }));
    expect(labels.filter(label => ordered.includes(label))).toEqual(ordered);
    const settings = menuItem(page, '作品の設定');
    const properties = menuItem(page, '作品のプロパティ');
    await expect(properties).toHaveCount(0);
    await settings.press('Enter');
    await expect(settings).toHaveAttribute('aria-expanded', 'true');
    await settings.press('Tab');
    await expect(properties).toBeFocused();
    await properties.press('Escape');
    await expect(settings).toBeFocused();
    await expect(settings).toHaveAttribute('aria-expanded', 'false');
    // A project without a file asks where to save it, and that file becomes its target.
    await menuItem(page, 'プロジェクトを保存').click();
    await saveDialog(page).getByRole('textbox', {name: '名前'}).fill('次の作品');
    await saveDialog(page).getByRole('combobox', {name: '保存形式'}).selectOption('embedded');
    await saveDialog(page).getByRole('button', {name: '保存先を選ぶ…'}).click();
    await expect(saveDialog(page)).toHaveCount(0);

    // A copy is written, and the project keeps its own file.
    await fileMenu(page).click();
    await menuItem(page, 'プロジェクトのコピーを保存…').click();
    await copyDialog(page).getByRole('textbox', {name: '名前'}).fill('写し');
    await copyDialog(page).getByRole('button', {name: '保存先を選ぶ…'}).click();
    await expect(copyDialog(page)).toHaveCount(0);
    // The copy can be opened in place of the original, so the editor asks which one to continue with.
    const saved = page.getByRole('dialog', {name: 'プロジェクトのコピーを保存しました', exact: true});
    await expect(saved).toContainText('写し');
    await saved.getByRole('button', {name: '元のプロジェクトで続ける', exact: true}).click();
    await expect(saved).toHaveCount(0);

    await page.evaluate(() => {globalThis.fileWorkflow.cancel = true;});
    await fileMenu(page).click();
    await menuItem(page, 'プロジェクトのコピーを保存…').click();
    await copyDialog(page).getByRole('textbox', {name: '名前'}).fill('キャンセルした名前');
    await copyDialog(page).getByRole('button', {name: '保存先を選ぶ…'}).click();
    await copyDialog(page).getByRole('button', {name: 'キャンセル'}).click();

    await fileMenu(page).click();
    await menuItem(page, 'プロジェクトを保存').click();
    await expect.poll(() => page.evaluate(() => globalThis.fileWorkflow.writes.map(write => write.name)))
        .toEqual(['次の作品.sb3', '写し.sb3', '次の作品.sb3']);
    const data = await page.evaluate(async () =>
        [...new Uint8Array(await globalThis.fileWorkflow.writes[2].blob.arrayBuffer())]);
    const zip = await Zip.loadAsync(Buffer.from(data));
    expect(JSON.parse(await zip.file('project.json').async('string')).targets.length).toBeGreaterThan(0);
});

test('downloads produce an editable SB3 and leave the project without a writable handle', async ({page}) => {
    await page.addInitScript(() => {window.showSaveFilePicker = undefined;});
    await openEditor(page);
    await fileMenu(page).click();
    await menuItem(page, 'プロジェクトのコピーを保存…').click();
    await copyDialog(page).getByRole('textbox', {name: '名前'}).fill('downloaded');
    const pending = page.waitForEvent('download');
    await copyDialog(page).getByRole('button', {name: '保存', exact: true}).click();
    const download = await pending;
    expect(download.suggestedFilename()).toBe('downloaded.sb3');
    const zip = await Zip.loadAsync(await readFile(await download.path()));
    expect(JSON.parse(await zip.file('project.json').async('string')).targets.length).toBeGreaterThan(0);
    await dismissDownloadNotice(page);
    // Without a file to overwrite, Save Project asks where to save again.
    await fileMenu(page).click();
    await menuItem(page, 'プロジェクトを保存').click();
    await expect(saveDialog(page)).toBeVisible();
});

for (const filename of ['single_sound.sb', 'unknown-opcode.sb2']) {
    test(`opens legacy ${filename} through the SB3 picker without making it an overwrite target`, async ({page, context}) => {
        const root = process.env.E2E_LEGACY_PROJECT_FIXTURES;
        test.skip(!root, 'Set E2E_LEGACY_PROJECT_FIXTURES to the pinned Scratch VM test/fixtures directory');
        const bytes = await readFile(path.join(root, filename));
        await context.addInitScript(() => { window.showSaveFilePicker = undefined; });
        await page.addInitScript(({bytes, filename}) => {
            window.showOpenFilePicker = async options => {
                globalThis.projectPickerOptions = options;
                // A real origin-private handle can cross the Editor tabs via structured clone.
                // No OS picker or user file is involved.
                const directory = await navigator.storage.getDirectory();
                const handle = await directory.getFileHandle(filename, {create: true});
                const writer = await handle.createWritable();
                await writer.write(new Uint8Array(bytes));
                await writer.close();
                return [handle];
            };
        }, {bytes: [...bytes], filename});
        await openEditor(page);
        await fileMenu(page).click();
        const opened = context.waitForEvent('page');
        await menuItem(page, 'SB3ファイルを開く…').click();
        expect(await page.evaluate(() => globalThis.projectPickerOptions.types.flatMap(type => type.accept['*/*']).sort()))
            .toEqual(['.sb', '.sb2', '.sb3']);
        page = await opened;
        await expect(page.getByPlaceholder('プロジェクトのタイトルを入力')).toHaveValue(filename.replace(/\.sb2?$/, ''));
        // The legacy file is not an overwrite target, so Save Project asks where to save.
        await fileMenu(page).click();
        await menuItem(page, 'プロジェクトを保存').click();
        const pending = page.waitForEvent('download');
        await saveDialog(page).getByRole('button', {name: '保存', exact: true}).click();
        const download = await pending;
        expect(download.suggestedFilename()).toBe(filename.replace(/\.sb2?$/, '.sb3'));
        const zip = await Zip.loadAsync(await readFile(await download.path()));
        expect(JSON.parse(await zip.file('project.json').async('string')).meta.semver).toBe('3.0.0');
    });
}
