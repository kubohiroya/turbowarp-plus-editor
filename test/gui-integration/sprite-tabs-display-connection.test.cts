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
