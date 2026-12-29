const {test, expect} = require('./fixtures.cts');
const {installMessageScripts, messageScriptPositions} = require('./message-scripts.cts');

async function openLayoutMenu(page, background, label, position) {
    await background.click({button: 'right', position});
    const trigger = page.getByRole('menuitem', {name: label, exact: true});
    await expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
    const submenu = page.getByRole('menu', {name: label, exact: true});
    return {trigger, submenu};
}

async function expectLayoutSelection(submenu, label) {
    await expect(submenu.getByRole('menuitemradio')).toHaveCount(3);
    const checked = submenu.getByRole('menuitemradio', {checked: true});
    await expect(checked).toHaveCount(1);
    await expect(checked).toHaveText(label);
}

test('message styles and script editing survive Z/N projection without moving free scripts', async ({page}) => {
    await page.goto('editor.html?lang=en&twPlusStandardLayout=1');
    await installMessageScripts(page);
    const surface = page.locator('.tw-script-view-surface');
    const workspace = page.locator('.injectionDiv').filter({has: surface});
    const original = await messageScriptPositions(page);
    // Code Views checks exact dash patterns and marker rendering in its browser suite.
    // Here the deployed Editor must supply both message kinds to each workspace view.
    const expectMessages = async scope => {
        await expect(scope.locator('[data-script-relation="message"][data-wait="false"]')).toHaveCount(1);
        await expect(scope.locator('[data-script-relation="message"][data-wait="true"]')).toHaveCount(1);
    };
    await expectMessages(workspace);
    const messageLines = workspace.locator('[data-script-relation="message"] .tw-script-relation-line');
    await expect.poll(() => messageLines.evaluateAll(lines => {
        const dashes = lines.map(line => getComputedStyle(line).strokeDasharray);
        return dashes.length === 2 && !dashes.includes('none') && dashes[0] !== dashes[1];
    })).toBe(true);
    for (const layout of ['Z', 'N']) {
        const background = layout === 'Z' ? workspace.locator('.blocklyMainBackground') : surface;
        const position = await emptyLayoutPosition(background);
        const menu = await openLayoutMenu(page, background, 'Code layout', position);
        await menu.trigger.hover();
        await menu.submenu.getByRole('menuitemradio', {name: (layout === 'Z' ? 'View by row (Z)' : 'View by column (N)'), exact: true}).click();
        await expect(surface).toBeVisible();
        await expectMessages(surface);

        const fold = page.locator('[data-script-fold-toggle="message-receiver"]');
        await fold.click();
        await expect(fold).toHaveAttribute('aria-expanded', 'false');
        await expectMessages(surface);
        await fold.click();
        await expect(fold).toHaveAttribute('aria-expanded', 'true');

        await surface.locator('[data-script-view-block="message-key"]').click();
        const dialog = page.getByRole('dialog', {name: 'Edit script'});
        await expect(dialog).toBeVisible();
        await dialog.locator('[data-id="message-key"] .blocklyEditableText').click();
        const key = layout === 'Z' ? 'a' : 'b';
        await page.locator('.blocklyDropDownDiv').getByText(key, {exact: true}).click();
        await dialog.getByRole('button', {name: 'Close', exact: true}).click();
        await expect(dialog).toBeHidden();
        await expect.poll(() => page.evaluate(() => window.vm.editingTarget.blocks
            .getBlock('message-key').fields.KEY_OPTION.value)).toBe(key);
        expect(await messageScriptPositions(page)).toEqual(original);
        await expect(surface).toBeVisible();
        await expectMessages(surface);
    }
    const menu = await openLayoutMenu(page, surface, 'Code layout', await emptyLayoutPosition(surface));
    await menu.trigger.hover();
    await menu.submenu.getByRole('menuitemradio', {name: 'Show actual positions', exact: true}).click();
    await expect(surface).toBeHidden();
    expect(await messageScriptPositions(page)).toEqual(original);
    await expectMessages(workspace);
});

// Block sizes depend on the current locale and zoom; open menus on a visible blank point.
async function emptyLayoutPosition(background) {
    return background.evaluate(element => {
        const box = element.getBoundingClientRect();
        for (let y = 25; y < Math.min(box.height, innerHeight - box.top) - 10; y += 40) {
            for (let x = 25; x < Math.min(box.width, innerWidth - box.left) - 10; x += 40) {
                const target = document.elementFromPoint(box.left + x, box.top + y);
                if (target && (target === element || element.contains(target)) && !target.closest('[data-script-view-block]')) {
                    return {x, y};
                }
            }
        }
        throw new Error('No visible code background point');
    });
}

// The menu bar's Code menu: its label is also the name of the code tab, and the Panels menu has the same icon class.
const codeMenu = page => page.locator('[class*="menu-bar_menu-bar-item"]')
    .filter({has: page.locator('.tw-code-menu__icon'), hasText: /^(コード|Code)/});

for (const locale of ['ja', 'en']) {
    test(`semantic rearrangement from the free background preserves messages and supports undo (${locale})`, async ({page}) => {
        await page.goto(`editor.html?lang=${locale}`);
        await installMessageScripts(page);
        const before = await messageScriptPositions(page);
        const surface = page.locator('.tw-script-view-surface');
        const workspace = page.locator('.injectionDiv').filter({has: surface});
        const background = workspace.locator('.blocklyMainBackground');
        const label = locale === 'ja' ? '呼び出しやメッセージに沿って並べる' : 'Arrange scripts by calls and messages';
        const open = async () => {
            // The Code menu of the menu bar offers it; the background menu no longer does.
            await background.click({button: 'right', position: await emptyLayoutPosition(background)});
            await expect(page.getByRole('menuitem', {name: label + '…', exact: true})).toHaveCount(0);
            await page.keyboard.press('Escape');
            await codeMenu(page).click();
            await page.getByRole('button', {name: `${label}…`, exact: true}).click();
            const dialog = page.getByRole('dialog', {name: label, exact: true});
            await expect(dialog.locator('[data-layout-metrics]')).toHaveCount(1);
            return dialog;
        };
        let dialog = await open();
        await expect(dialog.locator('[data-script-view-block]')).toHaveCount(3);
        await expect(dialog.locator('[data-semantic-relation="message"]')).toHaveCount(2);
        expect(await messageScriptPositions(page)).toEqual(before);
        await dialog.getByRole('button', {name: locale === 'ja' ? 'キャンセル' : 'Cancel', exact: true}).click();
        expect(await messageScriptPositions(page)).toEqual(before);
        dialog = await open();
        await dialog.getByRole('button', {name: locale === 'ja' ? '再配置する' : 'Rearrange', exact: true}).click();
        await expect(dialog).toBeHidden();
        const after = await messageScriptPositions(page);
        expect(after).not.toEqual(before);
        expect(after[1][0]).toBeGreaterThan(after[0][0]);
        expect(await page.evaluate(() => window.vm.editingTarget.blocks.getBlock('message-start').next)).toBe('message-send');
        const edit = page.getByText(locale === 'ja' ? '編集' : 'Edit', {exact: true});
        await edit.click();
        await page.getByRole('button', {name: locale === 'ja' ? '元に戻す' : 'Undo', exact: true}).click();
        await expect.poll(() => messageScriptPositions(page)).toEqual(before);
        await edit.click();
        await page.getByRole('button', {name: locale === 'ja' ? '繰り返し' : 'Redo', exact: true}).click();
        await expect.poll(() => messageScriptPositions(page)).toEqual(after);
    });
}

test('the real project loader retains the wait cursor through its host continuation', async ({page}) => {
    await page.goto('editor.html?lang=en');
    await page.waitForFunction(() => window.vm?.editingTarget && window.ScratchBlocks?.getMainWorkspace());
    await expect(page.locator('[data-tw-plus-wait-cursor]')).toHaveCount(0);
    // Only the element under the pointer takes the cursor. The menu bar stays while a project loads.
    const pointer = {x: 700, y: 20};
    await page.mouse.move(pointer.x, pointer.y);
    const shown = () => page.evaluate(({x, y}) => getComputedStyle(document.elementFromPoint(x, y)).cursor, pointer);
    expect(await shown()).not.toBe('wait');
    const cursor = await page.evaluate(async ({x, y}) => {
        const vm = window.vm;
        const shown = () => getComputedStyle(document.elementFromPoint(x, y)).cursor;
        let loading;
        const onLoaded = () => {loading = shown();};
        vm.runtime.on('PROJECT_LOADED', onLoaded);
        try {
            await vm.loadProject(vm.toJSON());
            const continuation = shown();
            const firstFrame = await new Promise(resolve => requestAnimationFrame(() => resolve(shown())));
            return {loading, continuation, firstFrame};
        } finally {
            vm.runtime.removeListener('PROJECT_LOADED', onLoaded);
        }
    }, pointer);
    expect(cursor).toEqual({loading: 'wait', continuation: 'wait', firstFrame: 'wait'});
    await expect(page.locator('[data-tw-plus-wait-cursor]')).toHaveCount(0);
    expect(await shown()).not.toBe('wait');
});

test('code view order and rearrangement preview preserve script connections and support undo', async ({page}) => {
    await page.goto('editor.html?lang=ja&twPlusStandardLayout=1');
    await page.waitForFunction(() => window.vm?.editingTarget && window.ScratchBlocks?.getMainWorkspace());
    const roots = [
        {id: 'upper-right', x: 420, y: 80},
        {id: 'lower-left', x: 80, y: 270},
        {id: 'lower-right', x: 420, y: 270},
        {id: 'upper-left', x: 80, y: 90}
    ];
    await page.evaluate(roots => {
        const target = window.vm.editingTarget;
        for (const root of roots) {
            target.blocks.createBlock({...root, opcode: 'event_whenflagclicked', topLevel: true,
                parent: null, next: root.id === 'upper-left' ? 'child' : null, shadow: false, fields: {}, inputs: {}});
        }
        target.blocks.createBlock({id: 'child', opcode: 'looks_show', topLevel: false, parent: 'upper-left',
            next: null, shadow: false, fields: {}, inputs: {}});
        window.vm.refreshWorkspace();
    }, roots);

    const original = roots.map(({x, y}) => [x, y]);
    const positions = () => page.evaluate(roots => roots.map(({id}) => {
        const {x, y} = window.vm.editingTarget.blocks.getBlock(id);
        return [x, y];
    }), roots);
    const readOrder = locator => locator.locator('[data-script-view-block]').evaluateAll(
        nodes => nodes.map(node => node.getAttribute('data-script-view-block')));
    const zOrder = ['upper-left', 'upper-right', 'lower-left', 'lower-right'];
    const nOrder = ['upper-left', 'lower-left', 'upper-right', 'lower-right'];
    const edit = page.getByText('編集', {exact: true});
    const code = codeMenu(page);
    const surface = page.locator('.tw-script-view-surface');
    const workspace = page.locator('.injectionDiv').filter({has: surface});
    const background = workspace.locator('.blocklyMainBackground');
    const backgroundPosition = {x: 255, y: 185};
    const serialPosition = {x: 175, y: 145};
    const layoutLabel = 'コードの表示方法';
    await edit.hover();
    await expect(workspace.locator('[data-workspace-minimap]')).toBeHidden();
    await expect(workspace.locator('.blocklyZoom')).toBeHidden();
    await workspace.hover({position: {x: 220, y: 150}});
    await expect(workspace.locator('[data-workspace-minimap]')).toBeVisible();
    await expect(workspace.locator('.blocklyZoom')).toBeVisible();
    await expect(page.locator('.tw-script-views')).toHaveCount(0);

    const block = workspace.locator('.blocklyBlockCanvas [data-id="upper-left"]');
    await block.click({button: 'right', position: {x: 25, y: 18}});
    await expect(page.locator('.blocklyWidgetDiv .blocklyContextMenu')).toBeVisible();
    await expect(page.getByRole('menuitem', {name: layoutLabel})).toHaveCount(0);
    await background.click({position: await emptyLayoutPosition(background)});
    await expect(page.locator('.blocklyWidgetDiv .blocklyContextMenu')).toBeHidden();

    const normal = await openLayoutMenu(page, background, layoutLabel, backgroundPosition);
    // Undo is in the Edit menu; the background menu keeps pasting first and deleting last.
    const items = page.locator('.blocklyWidgetDiv .blocklyContextMenu').getByRole('menuitem');
    await expect(page.getByRole('menuitem', {name: '取り消し', exact: true})).toHaveCount(0);
    await expect(items.first()).toHaveText(/^ファイルから読み込み…|^貼り付け/);
    await expect(items.last()).toHaveText('削除');
    await normal.trigger.hover();
    await expectLayoutSelection(normal.submenu, '配置どおりに表示');
    await normal.submenu.getByRole('menuitemradio', {name: '行順で縦に表示（Z）', exact: true}).click();
    await expect.poll(() => readOrder(surface)).toEqual(zOrder);
    const scale = () => page.evaluate(() => window.ScratchBlocks.getMainWorkspace().scale);
    const beforeZoom = await scale();
    await workspace.locator('[data-plus-zoom-action="in"]').click();
    await expect.poll(scale).toBeGreaterThan(beforeZoom);

    const z = await openLayoutMenu(page, surface, layoutLabel, serialPosition);
    await z.trigger.click();
    await expectLayoutSelection(z.submenu, '行順で縦に表示（Z）');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect.poll(() => readOrder(surface)).toEqual(nOrder);

    const n = await openLayoutMenu(page, surface, layoutLabel, serialPosition);
    await n.trigger.hover();
    await expectLayoutSelection(n.submenu, '列順で縦に表示（N）');
    await n.submenu.getByRole('menuitemradio', {name: '配置どおりに表示', exact: true}).click();
    await expect(surface).toBeHidden();
    expect(await positions()).toEqual(original);

    const rearrange = page.getByRole('button', {name: 'スクリプトを一列に並べる…', exact: true});
    await code.click();
    await expect(rearrange).toBeEnabled();
    await rearrange.click();
    const dialog = page.getByRole('dialog', {name: 'スクリプトを一列に並べる'});
    const preview = dialog.locator('.tw-script-layout-preview');
    await expect.poll(() => readOrder(preview)).toEqual(zOrder);
    await dialog.getByLabel('方向').selectOption('horizontal');
    await expect.poll(() => readOrder(preview)).toEqual(zOrder);
    await dialog.getByLabel('方向').selectOption('vertical');
    await dialog.getByLabel('順序').selectOption('n');
    await expect.poll(() => readOrder(preview)).toEqual(nOrder);
    await dialog.getByLabel('方向').selectOption('horizontal');
    await expect.poll(() => readOrder(preview)).toEqual(nOrder);
    await dialog.getByRole('button', {name: 'キャンセル'}).click();
    expect(await positions()).toEqual(original);

    await code.click();
    await rearrange.click();
    await dialog.getByLabel('順序').selectOption('n');
    await dialog.getByLabel('方向').selectOption('horizontal');
    const previewPositions = await preview.locator('[data-script-view-block]').evaluateAll(nodes =>
        Object.fromEntries(nodes.map(node => [
            node.getAttribute('data-script-view-block'),
            node.getAttribute('transform').match(/-?\d+(?:\.\d+)?/g).map(Number)
        ])));
    await dialog.getByRole('button', {name: '再配置する'}).click();
    await expect(dialog).toBeHidden();
    const moved = roots.map(({id}) => previewPositions[id]);
    await expect.poll(positions).toEqual(moved);
    expect(await page.evaluate(() => window.vm.editingTarget.blocks.getBlock('upper-left').next)).toBe('child');
    await edit.click();
    await page.getByRole('button', {name: '元に戻す', exact: true}).click();
    await expect.poll(positions).toEqual(original);
    await edit.click();
    await page.getByRole('button', {name: '繰り返し', exact: true}).click();
    await expect.poll(positions).toEqual(moved);

    await page.getByRole('tab', {name: 'コスチューム画像', exact: true}).click();
    await code.click();
    await expect(rearrange).toBeDisabled();
    await code.click();
    await page.getByRole('tab', {name: '音', exact: true}).click();
    await code.click();
    await expect(rearrange).toBeDisabled();
});

test('the hovered code panel owns its controls in a split editor', async ({page}) => {
    await page.goto('editor.html?lang=en&twPlusStandardLayout=1');
    const layout = page.getByRole('button', {name: 'Editor panel layout', exact: true});
    await layout.click();
    await page.getByRole('menuitem', {name: 'Split right', exact: true}).click();
    const inactive = page.locator('[data-code-preview]');
    const surface = page.locator('.tw-script-view-surface');
    const editing = page.locator('.injectionDiv').filter({has: surface});
    const label = 'Code layout';
    await expect(inactive.locator('.tw-script-view-surface')).toHaveCount(1);
    await inactive.hover({position: {x: 90, y: 180}});
    await expect(inactive.locator('[data-dockview-costume-thumbnail] img[src]')).toBeVisible();
    const preview = await openLayoutMenu(page, inactive, label, {x: 90, y: 180});
    await preview.trigger.hover();
    await expectLayoutSelection(preview.submenu, 'Show actual positions');
    await preview.submenu.getByRole('menuitemradio', {name: 'View by column (N)', exact: true}).click();
    await expect(inactive.locator('.tw-script-view-surface')).toBeVisible();
    await expect(editing.locator('.tw-script-view-surface')).toBeHidden();

    await editing.hover({position: {x: 200, y: 180}});
    await expect(inactive.locator('[data-dockview-costume-thumbnail] img[src]')).toBeHidden();
    const active = await openLayoutMenu(page, editing.locator('.blocklyMainBackground'), label, {x: 210, y: 160});
    await active.trigger.hover();
    await expectLayoutSelection(active.submenu, 'Show actual positions');
    await page.keyboard.press('Escape');

    await page.getByRole('button', {name: 'Run view opening options', exact: true}).click();
    await page.getByRole('menuitem', {name: 'Show in a tab', exact: true}).click();
    await page.getByRole('tab', {name: 'Run view', exact: true}).click();
    await codeMenu(page).click();
    await expect(page.getByRole('button', {name: 'Arrange scripts in one row or column…', exact: true})).toBeDisabled();
});
