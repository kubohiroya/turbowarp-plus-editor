const {test, expect} = require('./fixtures.cts');

// Parts that are handed no locale read the page's language (#1166).
const words = {
    ja: {
        minimap: ['表示範囲', 'ミニマップのサイズ', 'ミニマップの表示位置'],
        file: 'ファイル', create: '新しいプロジェクトを作成…', confirm: '作成',
        folder: 'ブラウザー内のプロジェクトフォルダ（Git 有効化）', git: 'ローカル Git', plans: 'マージプラン'
    },
    en: {
        minimap: ['Show in code area', 'Minimap size', 'Minimap position'],
        file: 'File', create: 'Create New Project…', confirm: 'Create',
        folder: 'Project folder in this browser (Git enabled)', git: 'Local Git', plans: 'Merge plans'
    }
};

for (const [language, text] of Object.entries(words)) {
    test(`the minimap menu and a new project's Git panel use the ${language} display language`, async ({page}) => {
        await page.goto(`editor.html?lang=${language}`);
        await page.waitForFunction(() => window.vm?.editingTarget && window.ScratchBlocks?.getMainWorkspace());
        await expect(page.locator('html')).toHaveAttribute('lang', language);

        const minimap = page.locator('[data-workspace-minimap]');
        await minimap.locator('..').hover({position: {x: 220, y: 150}});
        await minimap.click({button: 'right'});
        for (const name of text.minimap) await expect(page.getByText(name, {exact: true})).toBeVisible();
        await page.keyboard.press('Escape');

        await page.getByText(text.file, {exact: true}).first().click();
        await page.getByText(text.create, {exact: true}).click();
        const dialog = page.locator('dialog[open]');
        await dialog.getByText(text.folder, {exact: true}).click();
        // The default Japanese title cannot name a folder, so give the project one that can.
        await dialog.getByRole('textbox').first().fill('demo');
        await dialog.getByRole('button', {name: text.confirm, exact: true}).click();
        await page.getByText(text.git, {exact: true}).click();
        const panel = page.getByRole('region', {name: text.git, exact: true});
        await panel.getByRole('button', {name: text.plans, exact: true}).click();
        await expect(page.locator('dialog[open]').getByText(text.plans, {exact: true})).toBeVisible();
    });
}
