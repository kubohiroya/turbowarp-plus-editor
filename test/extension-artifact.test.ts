import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import {readPins, validatePins, root} from '../scripts/site/source.ts';
import {contentHash} from '../scripts/site/extension-assets.ts';
import {buildFamilyNotices, requiredFamilyPackages} from '../scripts/site/family-notices.ts';

test('production pins reject incomplete or unpinned extension dependency graphs', async () => {
    const pins = await readPins();
    for (const changes of [{vmRevision: 'develop'}, {packagerRevision: 'latest'},
        {loaderRepository: undefined}, {vmRepository: 'TurboWarp/scratch-vm'},
        {loaderSource: 'local'}, {loaderVersion: 'latest'}, {loaderIntegrity: 'unknown'}]) {
        assert.throws(() => validatePins({...pins, ...changes}));
    }
});

test('the deployment gate rejects changed builder assets and disabled-by-default metadata', async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'twplus-deploy-gate-'));
    try {
        const pins = await readPins();
        const revision = 'a'.repeat(40);
        const integration: {featureDefault: boolean; assets: Record<string, string>; loaderVersion?: string;
            loaderSource?: string; loaderIntegrity?: string} = {featureDefault: true, assets: {}};
        for (const key of ['loaderRepository', 'loaderVersion', 'loaderIntegrity', 'vmRepository', 'vmRevision', 'packagerRepository', 'packagerRevision']) integration[key] = pins[key];
        integration.loaderSource = pins.loaderSource;
        const files = ['index.html', 'editor.html', 'player.html', 'git-project-preview.html', 'LICENSE', 'NOTICE', 'assets/icon.svg',
            'assets/edit-button.css', 'plus-packager.html', 'plus-packager.js'];
        for (const name of files) {
            await fs.mkdir(path.dirname(path.join(directory, name)), {recursive: true});
            await fs.writeFile(path.join(directory, name), 'checked asset');
        }
        for (const name of ['plus-packager.html', 'plus-packager.js']) integration.assets[name] = contentHash('checked asset');
        const familyNotices = await buildFamilyNotices(directory,
            [{origin: 'turbowarp-plus-editor', directory: root, includeDev: true}], {
                required: requiredFamilyPackages.filter(name => !name.startsWith('scratch-')),
                warn: () => {}
            });
        const info = {siteRepository: 'https://github.com/kubohiroya/turbowarp-plus-editor', siteRevision: revision,
            repository: `https://github.com/${pins.guiRepository}`, revision: pins.guiRevision,
            coreRepository: `https://github.com/${pins.coreRepository}`, coreRevision: pins.coreRevision, coreVersion: pins.coreVersion,
            securityPackage: pins.securityPackage, securityVersion: pins.securityVersion, securityRevision: pins.securityRevision,
            previewReloadStyles: pins.previewReloadStyles, guiForks: {'scratch-paint': 'b'.repeat(40), 'scratch-vm': pins.vmRevision},
            extensionIntegration: integration, familyNotices};
        const writeInfo = () => fs.writeFile(path.join(directory, 'build-info.json'), JSON.stringify(info));
        const familyPath = path.join(directory, familyNotices.index);
        const family = JSON.parse(await fs.readFile(familyPath, 'utf8'));
        const vmNotice = {package: 'scratch-vm', version: '1.0.0',
            files: ['notices/scratch-vm/LICENSE'], source: {repository: 'https://github.com/kubohiroya/scratch-vm', revision: pins.vmRevision}};
        const paintNotice = {package: 'scratch-paint', version: '2.1.61', files: ['notices/scratch-paint/LICENSE'],
            source: {repository: 'https://github.com/kubohiroya/scratch-paint', revision: info.guiForks['scratch-paint']}};
        await fs.mkdir(path.join(directory, 'notices/scratch-paint'), {recursive: true});
        await fs.writeFile(path.join(directory, paintNotice.files[0]), 'license text');
        family.packages.push(paintNotice);
        const vmLicense = path.join(directory, vmNotice.files[0]);
        await fs.mkdir(path.dirname(vmLicense), {recursive: true});
        await fs.writeFile(vmLicense, 'license text');
        family.packages.push(vmNotice);
        const writeFamily = () => fs.writeFile(familyPath, JSON.stringify(family));
        await writeFamily();
        const check = () => spawnSync(process.execPath, [path.join(root, 'scripts/site/check-artifact.ts'), directory], {
            env: {...process.env, EXPECTED_REVISION: revision}, encoding: 'utf8'});
        await writeInfo();
        const clean = check();
        assert.equal(clean.status, 0, clean.stderr);
        info.securityRevision = 'f'.repeat(40);
        await writeInfo();
        assert.notEqual(check().status, 0);
        info.securityRevision = pins.securityRevision;
        info.previewReloadStyles = {...pins.previewReloadStyles, sha256: 'f'.repeat(64)};
        await writeInfo();
        assert.match(check().stderr, /Kamishibai preview CSS differs from the pin/);
        info.previewReloadStyles = pins.previewReloadStyles;
        await writeInfo();
        info.coreVersion = '0.5.0';
        await writeInfo();
        assert.notEqual(check().status, 0);
        info.coreVersion = pins.coreVersion;
        await writeInfo();
        await fs.writeFile(path.join(directory, 'plus-packager.js'), 'unreviewed replacement');
        assert.notEqual(check().status, 0);
        await fs.writeFile(path.join(directory, 'plus-packager.js'), 'checked asset');
        integration.featureDefault = false;
        await writeInfo();
        assert.notEqual(check().status, 0);
        integration.featureDefault = true;
        integration.loaderVersion = '0.0.1';
        await writeInfo();
        assert.notEqual(check().status, 0);
        integration.loaderVersion = pins.loaderVersion;
        // A published loader identity must match the tarball and source the pins name.
        integration.loaderIntegrity = 'sha512-' + Buffer.alloc(64, 3).toString('base64');
        await writeInfo();
        assert.notEqual(check().status, 0);
        integration.loaderIntegrity = pins.loaderIntegrity;
        assert.equal(pins.loaderSource, 'npm', 'production pins the published npm loader');
        integration.loaderSource = 'git';
        await writeInfo();
        assert.notEqual(check().status, 0);
        integration.loaderSource = 'npm';
        await writeInfo();
        assert.equal(check().status, 0);
        // Every bundled family package keeps its license text and source in the published notices.
        paintNotice.source.revision = 'c'.repeat(40);
        await writeFamily();
        assert.match(check().stderr, /Fork revision differs for scratch-paint/);
        paintNotice.source.revision = info.guiForks['scratch-paint'];
        family.packages.pop();
        await writeFamily();
        assert.match(check().stderr, /Bundled family package without notices/);
        family.packages.push(vmNotice);
        await writeFamily();
        const layout = family.packages.find(entry => entry.package === '@kubohiroya/turbowarp-plus-editor-workbench');
        const sourceURL = layout.source.tarball;
        layout.source.tarball = 'https://example.test/unreviewed.tgz';
        await writeFamily();
        assert.match(check().stderr, /Source (URL|metadata) differs from the pin/);
        layout.source.tarball = sourceURL;
        await writeFamily();
        if (sourceURL.startsWith('notices/')) {
            const archive = path.join(directory, sourceURL);
            const bytes = await fs.readFile(archive);
            await fs.writeFile(archive, 'unreviewed replacement');
            assert.match(check().stderr, /Source archive differs from the pin/);
            await fs.writeFile(archive, bytes);
        }
        await fs.rm(vmLicense);
        assert.match(check().stderr, /Missing notice|ENOENT/);
    } finally { await fs.rm(directory, {recursive: true, force: true}); }
});
