/**
 * Upgrade Extensions belongs to Workbench (the File menu item, the dialog, its condition) and to sb3-toolchain
 * (`planProjectExtensionUpgrades`); their own tests cover how it behaves. This checks only what the editor adds:
 * the pins, and the File menu slot handing every entry from `projectFileActions` through to the menu.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {test} from 'node:test';

const workbench = '@kubohiroya/turbowarp-plus-editor-workbench';
const toolchain = '@kubohiroya/sb3-toolchain';
const manifest = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const pinned = {...manifest.dependencies, ...manifest.devDependencies};
const lock = JSON.parse(fs.readFileSync('package-lock.json', 'utf8'));

test('sb3-toolchain 0.45.0, which plans the upgrades, is pinned and is the only copy', () => {
    assert.equal(pinned[toolchain], '0.45.0');
    assert.equal(manifest.overrides[toolchain], `$${toolchain}`);
    const copies = Object.entries(lock.packages as Record<string, {version: string}>)
        .filter(([key]) => key.endsWith(`node_modules/${toolchain}`))
        .map(([key, entry]) => [key, entry.version]);
    assert.deepEqual(copies, [[`node_modules/${toolchain}`, '0.45.0']]);
});

test('the File menu receives every action Workbench returns, so Upgrade Extensions is not dropped', () => {
    // The slot spreads the whole `projectFileActions` result into the menu entries instead of picking keys.
    const site = fs.readFileSync('site/gui-integration/index.ts', 'utf8');
    assert.match(site, /const actions = projectFileActions\(vm, locale, storage, \(\) => folder\?\.detach\(\), addExtension, workflows\);/);
    assert.match(site, /entries: \{\s*\.\.\.actions,/);
    // The pinned Workbench returns the entry (only with the Extension Loader's authoring host) and lists it
    // after Extensions….
    const dist = `node_modules/${workbench}/dist`;
    assert.ok(/upgradeExtensions: authoring \?/.test(fs.readFileSync(`${dist}/project-tools/integration.js`, 'utf8')),
        'projectFileActions returns upgradeExtensions when the authoring host is present');
    const menu = fs.readFileSync(`${dist}/project-file-menu.js`, 'utf8');
    const extensions = menu.indexOf("'Extensions…'");
    const upgrade = menu.indexOf("'Upgrade Extensions…'");
    assert.ok(extensions >= 0 && upgrade > extensions, 'Upgrade Extensions… follows Extensions…');
});

test('the pinned Workbench requests a wider execution mode only for the IDs the person confirmed', () => {
    // An old Kamishibai SB3 embeds the runtime as a sandboxed data: URL, and the published runtime runs
    // unsandboxed, so upgrading it needs this confirmation (sb3-toolchain 0.37.0's allowExecutionChange).
    const dist = `node_modules/${workbench}/dist/project-tools`;
    assert.match(fs.readFileSync(`${dist}/extension-updates.js`, 'utf8'), /allowExecutionChange: \[\.\.\.choices\.allowExecutionChange\]/);
    const form = fs.readFileSync(`${dist}/extension-upgrade-form.js`, 'utf8');
    assert.match(form, /needsExecutionConfirmation/);
    assert.match(form, /allowExecutionChange: \[\.\.\.executionConfirmed\]/);
});

test('the pinned Workbench opens an upgrade that changes loaded code in a new tab', () => {
    // TurboWarp cannot unload an extension, and the Kamishibai runtime's block editors stay registered,
    // so new code under a loaded ID must open in a new page rather than reload this one.
    const dist = `node_modules/${workbench}/dist/project-tools`;
    assert.match(fs.readFileSync(`${dist}/extension-updates.js`, 'utf8'), /'NEW_PAGE_REQUIRED'/);
    const integration = fs.readFileSync(`${dist}/integration.js`, 'utf8');
    assert.match(integration, /openInNewPage: file => openProjectInNewTab\(vm, \{ ?kind: 'file', file ?\}\)/);
    assert.match(integration, /loadedExtensions: \(\) => vm\.extensionManager\?\._loadedExtensions\?\.keys\(\)/);
});

test('the pinned Workbench says an upgrade that opens a new tab leaves this tab as it is', () => {
    // Without this, the dialog would say the project reloads and loses its undo history.
    const dist = `node_modules/${workbench}/dist/project-tools`;
    assert.match(fs.readFileSync(`${dist}/extension-updates.js`, 'utf8'), /opensInNewPage/);
    const form = fs.readFileSync(`${dist}/extension-upgrade-form.js`, 'utf8');
    assert.match(form, /updates\.opensInNewPage\(/);
    assert.match(form, /新しいタブで開きます。このタブの作品は元のままです。/);
});

test('Workbench is given the lookup of published code, so embedded code that names no version can be upgraded', () => {
    const site = fs.readFileSync('site/project-tools/index.ts', 'utf8');
    assert.match(site, /locatePublishedExtension: code => plusTrustedCatalog\.publishedURL\(code\)/);
    assert.match(fs.readFileSync(`node_modules/${workbench}/dist/project-tools/integration.js`, 'utf8'), /locatePublished: locatePublishedExtension/);
});
