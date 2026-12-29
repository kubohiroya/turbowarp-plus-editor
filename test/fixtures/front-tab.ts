import {expect, type Page} from '@playwright/test';

// Headless pages all report that they are in front, so tell the tabs which one the user is looking at.
export const lookAt = async (front: Page, behind?: Page) => {
    for (const [tab, visible] of [[behind, false], [front, true]] as const) await tab?.evaluate(shown => {
        Object.defineProperty(document, 'visibilityState', {value: shown ? 'visible' : 'hidden', configurable: true});
        document.hasFocus = () => shown;
        window.dispatchEvent(new Event(shown ? 'focus' : 'blur'));
        document.dispatchEvent(new Event('visibilitychange'));
    }, visible);
    // Tabs that share a project take input one at a time; wait until the right to edit has moved here.
    await expect.poll(() => front.evaluate(() => {
        let arrived = false;
        const note = () => {arrived = true;};
        document.documentElement.addEventListener('pointerup', note, {once: true});
        document.documentElement.dispatchEvent(new PointerEvent('pointerup'));
        document.documentElement.removeEventListener('pointerup', note);
        return arrived;
    })).toBe(true);
};
