const {test, expect} = require('./fixtures.cts');
const {fixture, installFixtures, includeUnusedExtensions, row, form, selection, saveSB3, reopenSB3} = require('./catalog.cts');

const alternative = fixture('palettealternative', 'embedded-file', ['variables', 'lists']);
const variableOnly = fixture('palettevariables', 'embedded-file', ['variables']);
const plain = fixture('paletteordinary', 'embedded-file');
// An offer follows adding an extension, and one is added only once, so each later offer takes another extension.
const hidingBoth = fixture('palettehidesboth', 'embedded-file', ['variables', 'lists']);
const nothingLeft = fixture('palettenothingleft', 'embedded-file', ['variables']);
const otherPalette = fixture('paletteotherpalette', 'embedded-file', ['variables']);
const extensions = [alternative, variableOnly, plain, hidingBoth, nothingLeft, otherPalette];

const offer = page => page.locator('.tw-palette-replacement-dialog');
const firstPalette = '標準 のコピー';
const secondPalette = '標準 のコピー 2';

async function expectNoOffer(page) {
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    await expect(offer(page)).toHaveCount(0);
}

async function openPaletteMenu(page) {
    const menu = page.locator('.tw-palette-menu-button:visible').first();
    if (!(await menu.isVisible())) {
        await page.locator('.injectionDiv:visible').first().hover({position: {x: 200, y: 150}});
    }
    await menu.click();
}

// The palette's ▼ menu opens the block palette editor over the palette.
async function openPaletteEditor(page) {
    await openPaletteMenu(page);
    await page.getByRole('menuitem', {name: '編集', exact: true}).click();
    return page.getByRole('region', {name: 'ブロックパレットを編集', exact: true});
}

async function closePaletteEditor(editor) {
    await editor.getByRole('button', {name: '完了', exact: true}).click();
    await expect(editor).toHaveCount(0);
}

// The standard palette always shows every group, so groups are hidden only in a palette of one's own.
async function copyStandardPalette(page, name) {
    const editor = await openPaletteEditor(page);
    await editor.locator('.dv-tab').filter({hasText: /^標準$/}).click({button: 'right'});
    await page.locator('.tw-bpe-menu').getByRole('menuitem', {name: '複製', exact: true}).click();
    await closePaletteEditor(editor);
    await expectShownPalette(page, name);
}

async function openPaletteChoices(page) {
    await openPaletteMenu(page);
    await page.getByRole('menuitem', {name: 'ブロックパレットを切り替える', exact: true}).click();
    return page.getByRole('menu', {name: 'ブロックパレットを切り替える', exact: true});
}

async function expectShownPalette(page, name) {
    const choices = await openPaletteChoices(page);
    await expect(choices.getByRole('menuitemradio', {name, exact: true})).toBeChecked();
    await page.keyboard.press('Escape');
    await expect(choices).toHaveCount(0);
}

async function choosePalette(page, name) {
    await (await openPaletteChoices(page)).getByRole('menuitemradio', {name, exact: true}).click();
    await expectShownPalette(page, name);
}

async function expectStandardGroups(page, {variables, lists}) {
    const category = id => page.locator(`.blocklyToolboxDiv:visible .scratchCategoryId-${id}`);
    await expect(category('motion')).toBeVisible();
    await expect(category('variables')).toHaveCount(variables ? 1 : 0);
    await expect(category('lists')).toHaveCount(lists ? 1 : 0);
}

// The block palette editor opens the library. The answer is given to the offer that must follow; without one, none may appear.
async function add(page, extension, title?: string, answer?: string, detail?: string) {
    const editor = await openPaletteEditor(page);
    await editor.getByRole('button', {name: '機能拡張セットの管理', exact: true}).click();
    await page.getByText('TurboWarp Plus', {exact: true}).click();
    await expect(selection(page).locator('.twextsec-row')).toHaveCount(extensions.length);
    await row(page, extension).getByRole('checkbox').check();
    await form(page, extension).check();
    await selection(page).getByRole('button', {name: '追加', exact: true}).click();
    await expect(selection(page)).toHaveCount(0);
    await expect.poll(() => page.evaluate(id => vm.extensionManager.isExtensionLoaded(id), extension.id)).toBe(true);
    if (title) {
        await expect(offer(page)).toHaveAccessibleName(title);
        if (detail) await expect(offer(page)).toContainText(detail);
        await offer(page).getByRole('button', {name: answer, exact: true}).click();
    }
    await expectNoOffer(page);
    await closePaletteEditor(editor);
    // The added extension joins the palette that is shown.
    await expect(page.locator(`.blocklyToolboxDiv:visible .scratchCategoryId-${extension.id}`)).toHaveCount(1);
}

const selectStage = (page, stage) => page.evaluate(stage => {
    const target = vm.runtime.targets.find(target => target.isStage === stage);
    vm.setEditingTarget(target.id);
}, stage);

const projectData = page => page.evaluate(() => {
    const project = JSON.parse(vm.toJSON());
    const stage = project.targets.find(target => target.isStage);
    const sprite = project.targets.find(target => !target.isStage);
    return {
        variable: stage.variables.palettevar,
        list: stage.lists.palettelist,
        block: Object.values(sprite.blocks as Record<string, {opcode?: string}>).find(block => block.opcode === 'data_setvariableto'),
        monitor: project.monitors.find(monitor => monitor.id === 'palettevar')?.visible
    };
});

test('replacement offers change only the active palette and never appear while reopening a project', async ({page, context}) => {
    await installFixtures(context, extensions);
    await context.addInitScript(() => {
        delete (window as any).showSaveFilePicker;
        delete (window as any).showOpenFilePicker;
    });
    await page.goto('editor.html?lang=ja&twPlusStandardLayout=1');
    await page.waitForFunction(() => window.vm?.editingTarget && window.ScratchBlocks?.getMainWorkspace());
    await includeUnusedExtensions(page);
    await selectStage(page, false);
    await copyStandardPalette(page, firstPalette);
    await copyStandardPalette(page, secondPalette);
    await choosePalette(page, firstPalette);
    await add(page, plain);
    await add(page, alternative, '標準の変数・リストを隠しますか？', '表示したまま');
    await add(page, variableOnly, '標準の変数を隠しますか？', '表示したまま');
    await expectStandardGroups(page, {variables: true, lists: true});

    await page.evaluate(() => {
        const stage = vm.runtime.getTargetForStage();
        stage.createVariable('palettevar', 'Palette fixture', '');
        stage.variables.palettevar.value = 27;
        stage.createVariable('palettelist', 'Palette fixture list', 'list');
        stage.variables.palettelist.value = ['hello'];
        const fields = {VARIABLE: {name: 'VARIABLE', id: 'palettevar', value: 'Palette fixture'}};
        vm.editingTarget.blocks.createBlock({id: 'paletteblock', opcode: 'data_setvariableto', fields,
            inputs: {}, parent: null, next: null, shadow: false, topLevel: true, x: 200, y: 100});
        const monitors = vm.runtime.monitorBlocks;
        monitors.createBlock({id: 'palettevar', opcode: 'data_variable', fields, inputs: {}, topLevel: true, shadow: false});
        monitors.changeBlock({id: 'palettevar', element: 'checkbox', value: true});
        vm.emitWorkspaceUpdate();
    });
    const before = await projectData(page);
    expect(before.variable).toEqual(['Palette fixture', 27]);
    expect(before.list).toEqual(['Palette fixture list', ['hello']]);
    expect(before.block).toBeTruthy();
    expect(before.monitor).toBe(true);

    await add(page, hidingBoth, '標準の変数・リストを隠しますか？', '隠す', `「${firstPalette}」`);
    await expectStandardGroups(page, {variables: false, lists: false});
    expect(await projectData(page)).toEqual(before);
    await expect.poll(() => page.evaluate(() => window.ScratchBlocks.getMainWorkspace().getAllBlocks(false)
        .some(block => block.type === 'data_setvariableto' && block.isMovable()))).toBe(true);

    // The shown palette has no variables left to hide.
    await add(page, nothingLeft);
    // The other palettes still show both groups, and hiding one there leaves the first palette as it is.
    await choosePalette(page, '標準');
    await expectStandardGroups(page, {variables: true, lists: true});
    await choosePalette(page, secondPalette);
    await expectStandardGroups(page, {variables: true, lists: true});
    await add(page, otherPalette, '標準の変数を隠しますか？', '隠す', `「${secondPalette}」`);
    await expectStandardGroups(page, {variables: false, lists: true});

    const reopened = await reopenSB3(page, await saveSB3(page));
    await expect.poll(() => reopened.evaluate(id => window.vm?.extensionManager.isExtensionLoaded(id), alternative.id)).toBe(true);
    await expectNoOffer(reopened);
    await selectStage(reopened, false);
    await choosePalette(reopened, firstPalette);
    await expectStandardGroups(reopened, {variables: false, lists: false});
    await choosePalette(reopened, secondPalette);
    await expectStandardGroups(reopened, {variables: false, lists: true});
    await choosePalette(reopened, '標準');
    await expectStandardGroups(reopened, {variables: true, lists: true});
    await expectNoOffer(reopened);
    expect(await projectData(reopened)).toEqual(before);
});


test('classic layout offers replacement after adding from its palette menu', async ({page, context}) => {
    await installFixtures(context, extensions);
    await page.goto('editor.html?lang=ja&twPlusStandardLayout=0');
    await page.waitForFunction(() => window.vm?.editingTarget && window.ScratchBlocks?.getMainWorkspace());
    await copyStandardPalette(page, firstPalette);
    await add(page, variableOnly, '標準の変数を隠しますか？', '隠す');
    // Inspect the edited palette even if the classic layout switched to the extensions tab.
    await choosePalette(page, firstPalette);
    await expectStandardGroups(page, {variables: false, lists: true});
});
