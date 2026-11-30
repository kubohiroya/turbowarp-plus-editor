const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {test} = require('node:test');
const connect = require('../../scripts/site/connect-sprite-tabs.cts');

const legacy = 'createTabComponent: () => new SpriteTab(document),';
const args = 'document, multiView ? id => panelDisplay.toggleFullscreen(id) : undefined';
const updated = `createTabComponent: () => new SpriteTab(${args}),`;
const source = readFileSync(require.resolve('@kubohiroya/turbowarp-plus-editor-workbench/sprite-tabs'), 'utf8');

test('the unsaved marker connection preserves the panel fullscreen callback', () => {
    const connected = connect(source.replace(legacy, updated));
    assert.ok(connected.includes(`const tab = new SpriteTab(${args});`));
    assert.ok(connected.includes('unsaved.tab(tab.element'));
});

test('the unsaved marker connection still accepts the preceding Workbench pin', () => {
    const connected = connect(source.replace(updated, legacy));
    assert.ok(connected.includes('const tab = new SpriteTab(document);'));
    assert.ok(connected.includes('unsaved.tab(tab.element'));
});

test('the document connection preserves close protection and accepts the earlier unguarded slot', () => {
    const legacyClose = '() => api.close()';
    const protectedClose = `() => { if (canCloseDocument(componentId))
                            api.close(); }`;
    for (const [input, guarded] of [[source, true], [source.replace(protectedClose, legacyClose), false]]) {
        const connected = connect(input);
        const start = connected.indexOf('const session = item.request.mount(');
        const end = connected.indexOf('documentWorkspace?.notifySave);', start) + 'documentWorkspace?.notifySave);'.length;
        assert.ok(start >= 0 && end > start);
        const mount = new Function('item', 'element', 'canCloseDocument', 'componentId', 'api', 'documentWorkspace',
            connected.slice(start, end));
        let close;
        let allowed = false;
        let calls = 0;
        mount({request: {mount: (_element, callback) => {close = callback; return {};}}}, {},
            id => {assert.equal(id, 'git-view'); return allowed;}, 'git-view', {close: () => calls++}, {});
        close();
        assert.equal(calls, guarded ? 0 : 1);
        allowed = true;
        close();
        assert.equal(calls, guarded ? 1 : 2);
    }
});
