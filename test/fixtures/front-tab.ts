import {expect, type Page} from '@playwright/test';

/** Whether the tab takes input. Tabs that share a project take it one at a time and drop it otherwise. */
export const takesInput = (page: Page) => page.evaluate(() => {
    let arrived = false;
    const note = () => {arrived = true;};
    document.documentElement.addEventListener('pointerup', note, {once: true});
    document.documentElement.dispatchEvent(new PointerEvent('pointerup'));
    document.documentElement.removeEventListener('pointerup', note);
    return arrived;
});

// Headless pages all report that they are in front, so tell the tabs which one the user is looking at.
export const lookAt = async (front: Page, behind?: Page) => {
    for (const [tab, visible] of [[behind, false], [front, true]] as const) await tab?.evaluate(shown => {
        Object.defineProperty(document, 'visibilityState', {value: shown ? 'visible' : 'hidden', configurable: true});
        document.hasFocus = () => shown;
        window.dispatchEvent(new Event(shown ? 'focus' : 'blur'));
        document.dispatchEvent(new Event('visibilitychange'));
    }, visible);
    // Wait until the right to edit has moved here.
    await expect.poll(() => takesInput(front)).toBe(true);
};
