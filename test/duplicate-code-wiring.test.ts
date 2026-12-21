/**
 * Find Duplicate Code belongs to Workbench (the Code menu item, the dialog, the results) and to the project
 * model (`findDuplicateCode`); their own tests cover how it behaves. This checks only what the editor adds:
 * the pins, one project model for every package so that the per-project connections are shared, and the
 * Code menu slot handing the VM through so that the item opens for that project.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {test} from 'node:test';

const workbench = '@kubohiroya/turbowarp-plus-editor-workbench';
const projectModel = '@kubohiroya/turbowarp-plus-editor-project-model';
const codeViews = '@kubohiroya/turbowarp-plus-editor-code-views';
const manifest = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const pinned = {...manifest.dependencies, ...manifest.devDependencies};
const lock = JSON.parse(fs.readFileSync('package-lock.json', 'utf8'));

test('Workbench 0.77.0 and the project model 0.4.1 it searches with are pinned together', () => {
    assert.equal(pinned[workbench], '0.77.0');
    assert.equal(pinned[projectModel], '0.4.1');
    assert.equal(manifest.overrides[projectModel], `$${projectModel}`);
    const copies = Object.entries(lock.packages as Record<string, {version: string}>)
        .filter(([key]) => key.endsWith(`node_modules/${projectModel}`))
        .map(([key, entry]) => [key, entry.version]);
    // A second copy would hold its own connections, and the search would not find the editor's navigation.
    assert.deepEqual(copies, [[`node_modules/${projectModel}`, '0.4.1']]);
});

test('the menu bar shows the Workbench Code menu and hands it the VM, so Find Duplicate Code opens for that project', async () => {
    // The menu bar connection passes the GUI's VM and locale to the host's Code menu slot.
    const menuBar = fs.readFileSync('scripts/site/connect-menu-bar-controls.cts', 'utf8');
    assert.match(menuBar, /host\?\.renderCodeMenu\?\.\(\{\s*vm: this\.props\.vm,\s*locale: this\.props\.intl\.locale,/);
    // The slot spreads those props into the Workbench Code menu, which looks up the opener by `vm.runtime`.
    const site = fs.readFileSync('site/gui-integration/index.ts', 'utf8');
    assert.match(site, /from '@kubohiroya\/turbowarp-plus-editor-workbench\/code-menu'/);
    assert.match(site, /export const renderCodeMenu = props => renderCodeCommands\(\{\.\.\.props,/);
    // The pinned Workbench offers the item and the per-project opener the editor tabs connect.
    const {duplicateCodeOpener} = await import(`${workbench}/duplicate-code`);
    assert.equal(typeof duplicateCodeOpener, 'function');
    assert.match(fs.readFileSync(`node_modules/${workbench}/dist/code-menu.js`, 'utf8'), /Find Duplicate Code…/);
});

test('Code Views is pinned to the version the pinned Workbench builds and tests its Code menu with', () => {
    // The Code menu calls the code area's methods (`unattachedBlocks`, ...). An older Code Views inside the
    // peer range lacked them, and opening the menu crashed the editor (#971).
    const workbenchManifest = JSON.parse(fs.readFileSync(`node_modules/${workbench}/package.json`, 'utf8'));
    // Workbench 0.62 names it as a caret range whose floor is the version it builds with. The pin may be a
    // later patch of that minor version (a 0.x caret range), but never older than the floor.
    const range = workbenchManifest.devDependencies[codeViews];
    assert.match(range, /^\^0\.\d+\.\d+$/);
    const [floor, version] = [range.slice(1), pinned[codeViews]].map(text => text.split('.').map(Number));
    assert.deepEqual(version.slice(0, 2), floor.slice(0, 2), `${pinned[codeViews]} is outside ${range}`);
    assert.ok(version[2] >= floor[2], `${pinned[codeViews]} is older than ${range}`);
});
