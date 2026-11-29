import {expect, type Page} from '@playwright/test';

// The ordinary target pane and the Plus drawer expose different stage selectors.
export const stageSelector = (page: Page) => page.getByRole('button', {name: /^(Stage|ステージ)$/})
    .or(page.locator('[class*="stage-selector_stage-selector_"]')).filter({visible: true}).first();

export default async function selectBackdrop(page: Page) {
    const stage = stageSelector(page);
    const expand = page.getByRole('button', {name: /^(Reveal sprite list|スプライト一覧を展開)$/});
    await expect(stage.or(expand).first()).toBeVisible();
    if (!await stage.isVisible()) {
        await expand.hover();
        const pin = page.getByRole('button', {name: /^(Pin sprite list|スプライト一覧を固定表示)$/});
        await expect(pin).toBeVisible();
        if (await pin.getAttribute('aria-pressed') === 'false') await pin.click();
    }
    await stage.click();
    await expect.poll(() => page.evaluate(() => (window as any).vm?.editingTarget?.isStage)).toBe(true);
}
