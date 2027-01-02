import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {readPins, sha} from './source.ts';
import {contentHash} from './extension-assets.ts';
import {familyForks, requiredFamilyPackages} from './family-notices.ts';

const pins = await readPins();
assert.ok(sha(process.env.EXPECTED_REVISION), 'Full site revision required');
const directory = process.argv[2];
assert.ok(directory);
const info = JSON.parse(await fs.readFile(path.join(directory, 'build-info.json'), 'utf8'));
assert.equal(info.siteRepository, 'https://github.com/kubohiroya/turbowarp-plus-editor');
assert.equal(info.siteRevision, process.env.EXPECTED_REVISION);
assert.equal(info.repository, `https://github.com/${pins.guiRepository}`);
assert.equal(info.revision, pins.guiRevision);
assert.equal(info.coreRepository, `https://github.com/${pins.coreRepository}`);
// The build checked this revision against the installed core; this job has no install, so it checks the version.
assert.ok(sha(info.coreRevision), 'The site must record the full core revision');
assert.equal(info.coreVersion, pins.coreVersion);
assert.equal(info.securityPackage, pins.securityPackage);
assert.equal(info.securityVersion, pins.securityVersion);
assert.equal(info.securityRevision, pins.securityRevision);
assert.deepEqual(info.previewReloadStyles, pins.previewReloadStyles, 'Kamishibai preview CSS differs from the pin');
for (const file of ['index.html', 'editor.html', 'player.html', 'git-project-preview.html', 'LICENSE', 'NOTICE', 'assets/icon.svg', 'assets/edit-button.css']) {
    assert.ok((await fs.stat(path.join(directory, file))).isFile(), `Missing site file: ${file}`);
}
assert.equal(info.familyNotices?.index, 'notices/family.json', 'Missing family package notices');
const family = JSON.parse(await fs.readFile(path.join(directory, info.familyNotices.index), 'utf8'));
for (const name of requiredFamilyPackages) {
    assert.ok(family.packages.some(entry => entry.package === name), `Bundled family package without notices: ${name}`);
}
for (const [name, repository] of Object.entries(familyForks)) {
    const entry = family.packages.find(pkg => pkg.package === name);
    assert.equal(entry.source?.repository, `https://github.com/${repository}`, `Unexpected source for ${name}`);
    assert.ok(sha(info.guiForks?.[name]), `Missing GUI fork revision for ${name}`);
    assert.equal(entry.source.revision, info.guiForks[name], `Fork revision differs for ${name}`);
}
assert.equal(info.guiForks['scratch-vm'], pins.vmRevision);
const lock = JSON.parse(await fs.readFile(new URL('../../package-lock.json', import.meta.url), 'utf8'));
const layout = '@kubohiroya/turbowarp-plus-editor-workbench';
const layoutLock = lock.packages[`node_modules/${layout}`];
const layoutNotice = family.packages.find(entry => entry.package === layout && entry.version === layoutLock?.version);
assert.ok(layoutLock && layoutNotice, `Bundled family package without notices: ${layout}`);
if (layoutLock.resolved.startsWith('https://registry.npmjs.org/')) {
    assert.equal(layoutNotice.source?.tarball, layoutLock.resolved, `Source URL differs from the pin: ${layout}`);
}
for (const entry of family.packages) {
    const installed = lock.packages[`node_modules/${entry.package}`];
    assert.ok(!installed?.resolved?.startsWith('file:'), `Bundled from a local archive: ${entry.package}`);
    assert.ok(entry.source?.repository, `Missing source repository: ${entry.package}`);
    for (const file of entry.files) assert.ok((await fs.stat(path.join(directory, file))).isFile(), `Missing notice: ${file}`);
}
if (pins.loaderRepository) {
    const integration = info.extensionIntegration;
    assert.ok(integration, 'Missing published extension integration identity');
    for (const key of ['loaderRepository', 'loaderVersion', 'loaderIntegrity', 'vmRepository', 'vmRevision', 'packagerRepository', 'packagerRevision']) {
        assert.equal(integration[key], pins[key], `Extension integration differs: ${key}`);
    }
    assert.equal(integration.loaderSource, pins.loaderSource, 'Extension integration differs: loaderSource');
    assert.equal(integration.featureDefault, true, 'Extension loader must default on');
    for (const name of ['plus-packager.html', 'plus-packager.js']) {
        assert.equal(contentHash(await fs.readFile(path.join(directory, name))), integration.assets[name], `Asset changed: ${name}`);
    }
}
console.log('The site artifact matches the checked integration sources.');
