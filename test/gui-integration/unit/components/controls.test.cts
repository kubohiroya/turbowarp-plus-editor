require('../extension-security/helpers.cts');
const {after, test} = require('node:test');
const assert = require('node:assert/strict');
const {JSDOM} = require('jsdom');
const dom = new JSDOM('<!doctype html><html><body></body></html>', {url: 'http://localhost/'});
for (const name of ['window', 'document', 'navigator', 'HTMLElement']) {
    Object.defineProperty(globalThis, name, {value: dom.window[name], configurable: true});
}
after(() => dom.window.close());
const React = require('react');
const {MessageChannel} = globalThis;
globalThis.MessageChannel = undefined;
const ReactDOM = require('react-dom');
// JSZip 4, which the VM loads, also opens a channel at once and would keep this process alive.
const VM = require('scratch-vm');
globalThis.MessageChannel = MessageChannel;
const {IntlProvider} = require('react-intl');
const {Provider, connect} = require('react-redux');
const {extendControls} = require('@kubohiroya/turbowarp-plus-editor-workbench/gui-stage');
// The GUI takes the host's part of its controls as it loads them.
const host: {connect: unknown; extendControls: unknown; renderStageControls?: (context) => unknown} = {connect, extendControls};
globalThis.__TW_GUI_HOST__ = host;
after(() => { delete globalThis.__TW_GUI_HOST__; });
const Controls = require('../../../src/components/controls/controls.jsx').default;
const StageControlsView = require('@kubohiroya/turbowarp-plus-editor-workbench/stage-controls-view').default;
const {createStageControlsService} = require('@kubohiroya/turbowarp-plus-editor-workbench/stage-controls');

const trackedService = () => {
    const service = createStageControlsService();
    let subscriptions = 0;
    const subscribe = service.subscribe;
    service.subscribe = listener => {
        subscriptions++;
        const release = subscribe(listener);
        return () => { subscriptions--; release(); };
    };
    return {service, subscriptions: () => subscriptions};
};
const fixture = t => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const unmount = () => ReactDOM.unmountComponentAtNode(container);
    t.after(() => { unmount(); container.remove(); });
    let vm = null;
    const store = {getState: () => ({scratchGui: {vm}}), subscribe: () => () => {}, dispatch: () => {}};
    const renderNode = (node, current = null) => {
        vm = current;
        ReactDOM.render(React.createElement(Provider, {store}, React.createElement(IntlProvider, {locale: 'en'}, node)), container);
    };
    // Each service stands for the VM that it belongs to.
    const render = (service, isSmall = false) => {
        host.renderStageControls = ({vm: current, isSmall: small}) => current &&
            React.createElement(StageControlsView, {service: current, isSmall: small});
        renderNode(React.createElement(Controls, {
            active: false, turbo: false, isSmall, onGreenFlagClick: () => {}, onStopAllClick: () => {}
        }), service);
    };
    return {container, render, renderNode, unmount};
};

test('a visible extension control in the pinned GUI after-Stop slot activates the host service', t => {
    const f = fixture(t);
    const {service} = trackedService();
    let clicks = 0;
    service.api.addButton({id: 'reload', label: '自動リロードの設定', onClick: () => clicks++}).update({visible: true});
    f.render(service);
    const button = f.container.querySelector<HTMLButtonElement>('[data-extension-stage-control="reload"]');
    assert.ok(button);
    assert.equal(f.container.querySelector('img[title="Stop"]').nextElementSibling, button);
    button.click();
    assert.equal(clicks, 1);
});

test('the host preserves the panel node and detaches it when replaced or unmounted', t => {
    const f = fixture(t);
    const tracked = trackedService();
    const panel = document.createElement('input');
    panel.value = 'retained draft';
    tracked.service.placePanel(panel);
    f.render(tracked.service);
    assert.equal(tracked.subscriptions(), 1);
    assert.equal(f.container.querySelector('input'), panel);
    f.render(tracked.service, true);
    assert.equal(f.container.querySelector('input'), panel);
    assert.equal(panel.value, 'retained draft');
    const next = document.createElement('input');
    tracked.service.placePanel(next);
    assert.equal(f.container.querySelectorAll('input').length, 1);
    assert.equal(f.container.querySelector('input'), next);
    assert.equal(panel.parentNode, null);
    f.unmount();
    assert.equal(tracked.subscriptions(), 0);
    assert.equal(next.parentNode, null);
    assert.equal(tracked.service.panel(), next, 'the service retains ownership of its panel');
});

test('the menu controls receive the detached recorder and forward activation and its state', async t => {
    const f = fixture(t);
    const {service} = trackedService();
    const recorder = document.createElement('div');
    recorder.textContent = '録画';
    let clicks = 0;
    recorder.addEventListener('click', () => clicks++);
    service.setRecordButton(recorder, '録画');
    f.renderNode(React.createElement(StageControlsView, {service, menuLocale: 'ja'}));
    const button = () => f.container.querySelector<HTMLButtonElement>('[data-addon-stage-control="mediarecorder"]');
    assert.equal(f.container.querySelector('[role="group"]'), null, 'not in the extension tray');
    assert.equal(button().getAttribute('aria-pressed'), 'false');
    assert.equal(recorder.parentNode, null, 'the add-on element stays out of the document');
    button().click();
    assert.equal(clicks, 1);
    recorder.textContent = '録画を停止';
    await new Promise(resolve => setTimeout(resolve));
    assert.equal(button().getAttribute('aria-pressed'), 'true');
    service.setRecordButton(null);
    assert.equal(button(), null);
});

test('switching VM services releases the old subscription and unmount releases the new one', t => {
    const f = fixture(t);
    const first = trackedService();
    const second = trackedService();
    const old = first.service.api.addButton({id: 'old', label: 'old', onClick: () => {}});
    old.update({visible: true});
    f.render(first.service);
    assert.equal(first.subscriptions(), 1);
    f.render(second.service);
    assert.equal(first.subscriptions(), 0);
    assert.equal(second.subscriptions(), 1);
    old.update({text: 'must not reappear'});
    assert.equal(f.container.querySelector('[data-extension-stage-control]'), null);
    f.unmount();
    assert.equal(second.subscriptions(), 0);
    f.render(null);
    assert.ok(f.container.querySelector('img[title="Stop"]'));
    assert.equal(f.container.querySelector('[data-extension-stage-control]'), null);
});

test('the host renderer gets the current VM and the size of the GUI container', t => {
    const f = fixture(t);
    const Container = require('../../../src/containers/controls.jsx').default.WrappedComponent;
    const first = Object.create(VM.prototype);
    const second = Object.create(VM.prototype);
    const contexts = [];
    host.renderStageControls = context => {
        contexts.push(context);
        return React.createElement('button', {id: 'host-control'}, 'Host');
    };
    const render = (vm, isSmall) => f.renderNode(React.createElement(Container, {
        vm, isSmall, isStarted: false, projectRunning: false, turbo: false, framerate: 30, interpolation: false
    }), vm);
    render(first, false);
    assert.deepEqual(contexts.at(-1), {vm: first, isSmall: false});
    assert.equal(f.container.querySelector('img[title="Stop"]').nextElementSibling.id, 'host-control');
    render(second, true);
    assert.deepEqual(contexts.at(-1), {vm: second, isSmall: true});
    delete host.renderStageControls;
    render(second, false);
    assert.equal(f.container.querySelector('#host-control'), null);
    assert.ok(f.container.querySelector('img[title="Stop"]'));
});
