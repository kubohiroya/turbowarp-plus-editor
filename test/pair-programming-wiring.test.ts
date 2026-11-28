/**
 * The pair-programming package owns its controls and their behaviour; its own tests cover them.
 * This only checks the editor's wiring: each GUI slot mounts the pinned package's control for the
 * VM and locale it was given, remounts when those change, and leaves nothing behind on unmount.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {after, test} from 'node:test';
import {JSDOM} from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body></body></html>', {url: 'http://localhost/'});
for (const name of ['window', 'document', 'navigator', 'HTMLElement', 'Node']) {
    Object.defineProperty(globalThis, name, {value: dom.window[name], configurable: true});
}
Object.assign(globalThis, {IS_REACT_ACT_ENVIRONMENT: true});
// jsdom has no modal dialogs; the package's guidance needs only opening and closing.
Object.assign(dom.window.HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {this.open = true;},
    close(this: HTMLDialogElement) {this.open = false; this.dispatchEvent(new dom.window.Event('close'));}
});
after(() => dom.window.close());

const React = (await import('react')).default;
const {createRoot} = await import('react-dom/client');
const {act} = await import('react');
const {registerPairController} = await import('@kubohiroya/turbowarp-plus-editor-pair-programming');
const {PairProgrammingControls, renderAccountControls} = await import('../site/gui-integration/lib/tw-plus-pair-programming.ts');

const render = (element: React.ReactElement) => {
    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);
    act(() => root.render(element));
    return {
        container,
        update: (next: React.ReactElement) => act(() => root.render(next)),
        unmount: () => {act(() => root.unmount()); container.remove();}
    };
};
// Enough of a controller for the controls to show that they follow the VM they were mounted for.
const controller = () => ({session: null, busy: false, editable: true, resumeSuggested: false,
    subscribe: () => () => {}, selectedAccount: () => undefined, signingOut: new Set(),
    host: {accounts: {list: () => []}}});

test('the stage controls slot mounts the pair button for its VM and locale', () => {
    const vm = {}, other = {};
    const view = render(React.createElement(PairProgrammingControls, {vm, locale: 'ja'}));
    const trigger = () => view.container.querySelectorAll<HTMLButtonElement>('.tw-pair-trigger');
    assert.equal(trigger().length, 1);
    assert.equal(trigger()[0].dataset.state, 'unavailable');
    assert.match(trigger()[0].getAttribute('aria-label') ?? '', /^ペアプログラミング/);
    const release = registerPairController(other, controller() as never);
    assert.equal(trigger()[0].dataset.state, 'unavailable', 'another VM\'s controller is not shown');
    release();
    const unregister = registerPairController(vm, controller() as never);
    assert.equal(trigger()[0].dataset.state, 'idle');
    view.update(React.createElement(PairProgrammingControls, {vm, locale: 'en'}));
    assert.equal(trigger().length, 1, 'a locale change remounts instead of adding a second button');
    assert.match(trigger()[0].getAttribute('aria-label') ?? '', /^Pair programming/);
    unregister();
    view.unmount();
    assert.equal(document.querySelectorAll('.tw-pair-trigger, .tw-pair-resume').length, 0);
});

test('the pair button guidance opens a folder for its VM and locale, and a re-render keeps the same button', () => {
    const vm = {}, opened: unknown[] = [];
    const openFolder = (target: object, locale: string) => {opened.push([target, locale]);};
    const view = render(React.createElement(PairProgrammingControls, {vm, locale: 'ja', openFolder}));
    const first = view.container.querySelector<HTMLButtonElement>('.tw-pair-trigger');
    view.update(React.createElement(PairProgrammingControls, {vm, locale: 'ja', openFolder}));
    assert.equal(view.container.querySelector('.tw-pair-trigger'), first, 'the same openFolder keeps the mounted button');
    first?.click();
    const guide = document.querySelector('dialog.tw-pair-unavailable');
    const open = [...guide?.querySelectorAll('button') ?? []].find(button => button.textContent === '作品フォルダーを開く');
    assert.ok(open, 'the guidance offers the host\'s folder chooser');
    open.click();
    assert.equal(opened.length, 1);
    assert.equal((opened[0] as unknown[])[0], vm, 'the folder opens for the VM this button belongs to');
    assert.equal((opened[0] as unknown[])[1], 'ja');
    view.unmount();
    document.querySelectorAll('dialog').forEach(dialog => dialog.remove());
});

test('the menu bar socket mounts the account avatar for its VM and cleans up its menu', () => {
    const vm = {};
    const unregister = registerPairController(vm, controller() as never);
    const view = render(renderAccountControls({vm, locale: 'ja'}));
    const trigger = view.container.querySelector<HTMLButtonElement>('.tw-pair-account-trigger');
    assert.ok(trigger);
    assert.equal(trigger.disabled, false);
    assert.match(trigger.getAttribute('aria-label') ?? '', /^アカウント・ペアプロ/);
    assert.equal(document.querySelectorAll('.tw-pair-account-menu').length, 1);
    view.unmount();
    unregister();
    assert.equal(document.querySelectorAll('.tw-pair-account-trigger, .tw-pair-account-menu').length, 0);
});

test('the GUI integration exports the menu bar socket from this wiring', () => {
    const source = fs.readFileSync('site/gui-integration/index.ts', 'utf8');
    assert.match(source, /export \{renderAccountControls\} from '\.\/lib\/tw-plus-pair-programming\.ts';/);
    assert.match(source, /React\.createElement\(StageControlsView, \{service, isSmall, menuLocale\}, pair\) : pair/);
    assert.match(source, /React\.createElement\(PairProgrammingControls, \{vm, locale: menuLocale, openFolder: openProjectFolder\}\)/);
});
