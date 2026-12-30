import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readStartupFeatureFlags} from '../config/feature-flags.ts';
import {readWebStartupFeatureFlags} from '../config/web-startup-feature-flags.ts';
import {bootstrapExtensionLoader} from '../src/extension-loader.ts';

test('startup defaults on, supports explicit opt-in/out, rejects invalid values and is immutable', () => {
    for (const search of ['', '?lang=ja', '?twPlusExtensions=1', '?twPlusExtensionLoader=1']) {
        const flags = readWebStartupFeatureFlags(search);
        assert.equal(flags.extensionLoader, true);
        assert.equal(Object.isFrozen(flags), true);
    }
    for (const search of ['?twPlusExtensionLoader=true', '?twPlusExtensionLoader=false',
        '?twPlusExtensionLoader=0', '?twPlusExtensionLoader=']) {
        assert.equal(readWebStartupFeatureFlags(search).extensionLoader, false);
    }
});

test('disabled bootstrap never accesses host modules or project data', async () => {
    const forbidden = new Proxy({createExtensionLoader: undefined, installExtensionLoader: undefined}, {get() { throw new Error('accessed'); }});
    const result = await bootstrapExtensionLoader({startupSearch: '?twPlusExtensionLoader=0',
        loaderModule: forbidden, integration: forbidden});
    assert.equal(result.enabled, false);
    await result.dispose();
});

test('enabled bootstrap requires trusted host modules', async () => {
    await assert.rejects(bootstrapExtensionLoader({startupSearch: ''}), TypeError);
});

function fixture(install = undefined) {
    const calls = [];
    const ports = {hostOwned: true};
    const loaderOptions = {maxBytes: 123};
    const loader = {async unload() { calls.push('unload'); }};
    const host = {};
    return {calls, options: {
        startupSearch: '', host, ports, loaderOptions,
        loaderModule: {createExtensionLoader(actualPorts, actualOptions) {
            assert.equal(actualPorts, ports);
            assert.equal(actualOptions, loaderOptions);
            calls.push('create');
            return loader;
        }},
        integration: {async installExtensionLoader(actualHost, actualLoader) {
            assert.equal(actualHost, host);
            assert.equal(actualLoader, loader);
            calls.push('install');
            if (install) return install(calls);
            return async () => { calls.push('uninstall'); };
        }}
    }};
}

test('host modules receive ports unchanged and disposal restores once before unloading', async () => {
    const {calls, options} = fixture();
    const result = await bootstrapExtensionLoader(options);
    assert.equal(result.enabled, true);
    const first = result.dispose();
    assert.equal(first, result.dispose());
    await first;
    assert.deepEqual(calls, ['create', 'install', 'uninstall', 'unload']);
});

test('failed installation unloads the core', async () => {
    const {calls, options} = fixture(() => { throw new Error('installation failed'); });
    await assert.rejects(bootstrapExtensionLoader(options), /installation failed/);
    assert.deepEqual(calls, ['create', 'install', 'unload']);
});

test('missing uninstall is an integration error and unloads the core', async () => {
    const {calls, options} = fixture(() => null);
    await assert.rejects(bootstrapExtensionLoader(options), /uninstall function/);
    assert.deepEqual(calls, ['create', 'install', 'unload']);
});

test('installation and cleanup failures are both retained', async () => {
    const {options} = fixture(() => { throw new Error('installation failed'); });
    options.loaderModule.createExtensionLoader = () => ({
        async unload() { throw new Error('cleanup failed'); }
    });
    options.integration.installExtensionLoader = async () => { throw new Error('installation failed'); };
    await assert.rejects(bootstrapExtensionLoader(options), (error: Error & {code?: string; status?: number; errors?: Error[]}) => {
        assert.equal(error instanceof AggregateError, true);
        assert.deepEqual(error.errors.map(item => item.message), ['installation failed', 'cleanup failed']);
        return true;
    });
});

test('uninstall failure still unloads and repeated disposal preserves the failure', async () => {
    const {calls, options} = fixture(() => async () => {
        calls.push('uninstall');
        throw new Error('restore failed');
    });
    const result = await bootstrapExtensionLoader(options);
    await assert.rejects(result.dispose(), /restore failed/);
    await assert.rejects(result.dispose(), /restore failed/);
    assert.deepEqual(calls, ['create', 'install', 'uninstall', 'unload']);
});

test('teardown retains the first unload failure when host recovery also fails', async () => {
    const result = await bootstrapExtensionLoader({
        startupSearch: '',
        loaderModule: {createExtensionLoader: () => ({
            async unload() { throw new Error('host recovery required'); }
        })},
        integration: {installExtensionLoader: () => async () => {
            throw new Error('registration unload failed');
        }}
    });
    await assert.rejects(result.dispose(), (error: Error & {code?: string; status?: number; errors?: Error[]}) => {
        assert.equal(error instanceof AggregateError, true);
        assert.deepEqual(error.errors.map(item => item.message),
            ['registration unload failed', 'host recovery required']);
        return true;
    });
});


test('startup flags carry the extension loader and default-on project tools switches', () => {
    for (const query of ['', '?twPlusExtensionLoader=1', '?twPlusScriptTransfer=0', '?twPlusScriptTransfer=1']) {
        assert.deepEqual(Object.keys(readWebStartupFeatureFlags(query)), ['extensionLoader', 'projectTools', 'manualProjectURI', 'payloadFormats', 'spriteProperties', 'splitter', 'windowLayout', 'backpackPopout', 'internalWindows', 'stagePanel', 'stageDisplayMenu', 'targetList', 'spriteCodeWindows', 'standardLayout', 'extensionFileMenu', 'paletteDeletePreview', 'paletteCategoryReorder', 'horizontalBlockPalette', 'contextMenuIcons', 'localGit', 'gitRestoreVersion', 'workspaceMinimap', 'stageCodePrewarm', 'saveWorkspace', 'newProjectSb3Format', 'coCreation']);
        assert.equal(readWebStartupFeatureFlags(query).projectTools, true);
    }
});

test('the local Git panel and project restore default on and support startup rollback', () => {
    assert.equal(readWebStartupFeatureFlags().localGit, true);
    assert.equal(readWebStartupFeatureFlags('?twPlusLocalGit=0').localGit, false);
    assert.equal(readWebStartupFeatureFlags().gitRestoreVersion, true);
    assert.equal(readWebStartupFeatureFlags('?twPlusGitRestoreVersion=1').gitRestoreVersion, true);
    for (const query of ['?twPlusGitRestoreVersion=0', '?twPlusGitRestoreVersion=', '?twPlusGitRestoreVersion=true',
        '?twPlusLocalGit=0', '?twPlusLocalGit=0&twPlusGitRestoreVersion=1']) {
        assert.equal(readWebStartupFeatureFlags(query).gitRestoreVersion, false, query);
    }
});

test('splitter opt-in does not change other startup flag defaults', () => {
    for (const search of ['', '?twPlusWindowLayout=0', '?twPlusWindowLayout=', '?twPlusWindowLayout=true']) {
        assert.equal(readWebStartupFeatureFlags(search).windowLayout, false);
    }
    assert.deepEqual(readWebStartupFeatureFlags('?twPlusWindowLayout=1&twPlusExtensionLoader=0'),
        {extensionLoader: false, projectTools: true, manualProjectURI: false, payloadFormats: true, spriteProperties: false, splitter: true, windowLayout: true, backpackPopout: false, internalWindows: false, stagePanel: false, stageDisplayMenu: true, targetList: false, spriteCodeWindows: false, standardLayout: true, extensionFileMenu: true, paletteDeletePreview: true, paletteCategoryReorder: true, horizontalBlockPalette: true, contextMenuIcons: true, localGit: true, gitRestoreVersion: true, workspaceMinimap: true, stageCodePrewarm: true, saveWorkspace: true, newProjectSb3Format: false, coCreation: false});
    assert.equal(readStartupFeatureFlags({twPlusWindowLayout: '1'}).windowLayout, true);
});

test('Backpack popout requires both startup opt-ins', () => {
    for (const query of ['', '?twPlusBackpackPopout=1', '?twPlusWindowLayout=0&twPlusBackpackPopout=1',
        '?twPlusWindowLayout=1&twPlusBackpackPopout=true']) {
        assert.equal(readWebStartupFeatureFlags(query).backpackPopout, false);
    }
    assert.equal(readWebStartupFeatureFlags('?twPlusWindowLayout=1&twPlusBackpackPopout=1').backpackPopout, true);
});

test('in-app windows require flexible layout and are independent of Backpack popouts', () => {
    for (const query of ['', '?twPlusInternalWindows=1', '?twPlusWindowLayout=1&twPlusInternalWindows=0',
        '?twPlusWindowLayout=1&twPlusInternalWindows=true', '?twPlusWindowLayout=1&twPlusBackpackPopout=1']) {
        assert.equal(readWebStartupFeatureFlags(query).internalWindows, false);
    }
    const flags = readWebStartupFeatureFlags('?twPlusWindowLayout=1&twPlusInternalWindows=1');
    assert.equal(flags.internalWindows, true);
    assert.equal(flags.backpackPopout, false);
});

test('sprite properties requires a separate explicit startup opt-in', () => {
    for (const search of ['', '?twPlusSpriteProperties=0', '?twPlusSpriteProperties=', '?twPlusSpriteProperties=true']) {
        assert.equal(readWebStartupFeatureFlags(search).spriteProperties, false);
    }
    assert.deepEqual(readWebStartupFeatureFlags('?twPlusSpriteProperties=1'),
        {extensionLoader: true, projectTools: true, manualProjectURI: true, payloadFormats: true, spriteProperties: true, splitter: true, windowLayout: false, backpackPopout: false, internalWindows: false, stagePanel: false, stageDisplayMenu: true, targetList: false, spriteCodeWindows: false, standardLayout: true, extensionFileMenu: true, paletteDeletePreview: true, paletteCategoryReorder: true, horizontalBlockPalette: true, contextMenuIcons: true, localGit: true, gitRestoreVersion: true, workspaceMinimap: true, stageCodePrewarm: true, saveWorkspace: true, newProjectSb3Format: false, coCreation: false});
});

test('the stage panel opt-in depends on flexible layout and internal windows', () => {
    const layout = '?twPlusWindowLayout=1&twPlusInternalWindows=1';
    for (const search of [layout, layout + '&twPlusStagePanel=0', '?twPlusStagePanel=1',
        '?twPlusWindowLayout=1&twPlusStagePanel=1']) {
        assert.equal(readWebStartupFeatureFlags(search).stagePanel, false);
    }
    assert.equal(readWebStartupFeatureFlags(layout + '&twPlusStagePanel=1').stagePanel, true);
});

test('stage display menu defaults on with Plus layout and supports explicit rollback', () => {
    assert.equal(readWebStartupFeatureFlags().stageDisplayMenu, true);
    assert.equal(readWebStartupFeatureFlags('?twPlusStandardLayout=0').stageDisplayMenu, false);
    assert.equal(readStartupFeatureFlags().stageDisplayMenu, false);
    for (const query of ['?twPlusStageDisplayMenu=0', '?twPlusStageDisplayMenu=true', '?twPlusStageDisplayMenu=']) {
        assert.equal(readWebStartupFeatureFlags(query).stageDisplayMenu, false);
    }
    assert.equal(readWebStartupFeatureFlags('?twPlusStandardLayout=0&twPlusStageDisplayMenu=1').stageDisplayMenu, true);
});

test('the target list opt-in is independent of the stage panel and requires internal windows', () => {
    const query = '?twPlusWindowLayout=1&twPlusTargetList=1';
    assert.equal(readWebStartupFeatureFlags(query).targetList, false);
    const flags = readWebStartupFeatureFlags(query + '&twPlusInternalWindows=1');
    assert.equal(flags.targetList, true);
    assert.equal(flags.stagePanel, false);
});

test('splitters default on independently of undocking and support explicit rollback', () => {
    assert.equal(readWebStartupFeatureFlags().splitter, true);
    assert.equal(readWebStartupFeatureFlags('?twPlusWindowLayout=0').splitter, true);
    const flags = readWebStartupFeatureFlags('?twPlusSplitter=0&twPlusWindowLayout=1&twPlusInternalWindows=1');
    assert.equal(flags.splitter, false);
    assert.equal(flags.internalWindows, true);
});

test('the palette delete preview defaults on and supports startup rollback', () => {
    assert.equal(readStartupFeatureFlags().paletteDeletePreview, true);
    assert.equal(readWebStartupFeatureFlags().paletteDeletePreview, true);
    for (const search of ['?twPlusPaletteDeletePreview=0', '?twPlusPaletteDeletePreview=', '?twPlusPaletteDeletePreview=true']) {
        assert.equal(readWebStartupFeatureFlags(search).paletteDeletePreview, false);
    }
    assert.equal(readWebStartupFeatureFlags('?twPlusPaletteDeletePreview=1').paletteDeletePreview, true);
});

test('the web editor defaults to Plus layout and supports startup rollback', () => {
    assert.equal(readWebStartupFeatureFlags().standardLayout, true);
    assert.equal(readWebStartupFeatureFlags('?newbie=1').standardLayout, false);
    assert.equal(readWebStartupFeatureFlags('?newbie=1&twPlusStandardLayout=1').standardLayout, false);
    assert.equal(readWebStartupFeatureFlags('?newbie=0').standardLayout, true);
    assert.equal(readWebStartupFeatureFlags('?newbie=1').workspaceMinimap, false);
    assert.equal(readStartupFeatureFlags().standardLayout, false);
    for (const search of ['?twPlusStandardLayout=0', '?twPlusStandardLayout=', '?twPlusStandardLayout=true']) {
        assert.equal(readWebStartupFeatureFlags(search).standardLayout, false);
    }
    assert.equal(readWebStartupFeatureFlags('?twPlusStandardLayout=1').standardLayout, true);
});

test('the File menu change defaults on in Plus layout and supports rollback', () => {
    for (const search of ['?twPlusExtensionFileMenu=0', '?twPlusExtensionFileMenu=true',
        '?twPlusExtensionFileMenu=1&twPlusStandardLayout=0']) {
        assert.equal(readWebStartupFeatureFlags(search).extensionFileMenu, false);
    }
    assert.equal(readWebStartupFeatureFlags().extensionFileMenu, true);
    assert.equal(readWebStartupFeatureFlags('?twPlusExtensionFileMenu=1').extensionFileMenu, true);
    assert.equal(readWebStartupFeatureFlags('?twPlusStandardLayout=1&twPlusExtensionFileMenu=1').extensionFileMenu, true);
});

test('manual block palette switching defaults on and supports startup rollback', () => {
    assert.equal(readStartupFeatureFlags().horizontalBlockPalette, true);
    for (const search of ['', '?twPlusStandardLayout=1', '?twPlusHorizontalBlockPalette=1']) {
        assert.equal(readWebStartupFeatureFlags(search).horizontalBlockPalette, true, search);
    }
    for (const value of ['0', '', 'true', 'invalid']) {
        assert.equal(readWebStartupFeatureFlags(`?twPlusHorizontalBlockPalette=${value}`).horizontalBlockPalette, false);
    }
});

test('context menu icons default on with a startup opt-out', () => {
    assert.equal(readWebStartupFeatureFlags().contextMenuIcons, true);
    for (const search of ['?twPlusContextMenuIcons=0', '?twPlusContextMenuIcons=true']) {
        assert.equal(readWebStartupFeatureFlags(search).contextMenuIcons, false);
    }
    assert.equal(readWebStartupFeatureFlags('?twPlusContextMenuIcons=1').contextMenuIcons, true);
});

test('sprite code windows are opt-in and use the internal window layout', () => {
    assert.equal(readWebStartupFeatureFlags().spriteCodeWindows, false);
    assert.equal(readWebStartupFeatureFlags('?twPlusSpriteCodeWindows=1').spriteCodeWindows, false);
    const layout = '?twPlusWindowLayout=1&twPlusInternalWindows=1';
    assert.equal(readWebStartupFeatureFlags(layout).spriteCodeWindows, false);
    assert.equal(readWebStartupFeatureFlags(layout + '&twPlusSpriteCodeWindows=1').spriteCodeWindows, true);
});

test('the workspace minimap defaults on and supports explicit opt-out', () => {
    assert.equal(readStartupFeatureFlags().workspaceMinimap, false);
    assert.equal(readWebStartupFeatureFlags().workspaceMinimap, true);
    for (const query of ['?twPlusWorkspaceMinimap=0', '?twPlusWorkspaceMinimap=true']) {
        assert.equal(readWebStartupFeatureFlags(query).workspaceMinimap, false);
    }
    assert.equal(readWebStartupFeatureFlags('?twPlusWorkspaceMinimap=1').workspaceMinimap, true);
    assert.equal(readWebStartupFeatureFlags('?twPlusStandardLayout=1&twPlusWorkspaceMinimap=1').workspaceMinimap, true);
    for (const query of ['?twPlusStandardLayout=0', '?twPlusStandardLayout=0&twPlusWorkspaceMinimap=1']) {
        assert.equal(readWebStartupFeatureFlags(query).workspaceMinimap, false);
    }
});

test('saving the screen into the project defaults on and supports explicit opt-out', () => {
    assert.equal(readStartupFeatureFlags().saveWorkspace, true);
    assert.equal(readWebStartupFeatureFlags('?twPlusSaveWorkspace=1').saveWorkspace, true);
    for (const value of ['0', '', 'invalid']) {
        assert.equal(readWebStartupFeatureFlags(`?twPlusSaveWorkspace=${value}`).saveWorkspace, false);
    }
});

test('editing project payload formats defaults on and supports explicit opt-out', () => {
    assert.equal(readStartupFeatureFlags().payloadFormats, true);
    assert.equal(readWebStartupFeatureFlags('?lang=ja').payloadFormats, true);
    assert.equal(readWebStartupFeatureFlags('?twPlusPayloadFormats=1').payloadFormats, true);
    for (const value of ['0', '', 'invalid']) {
        assert.equal(readWebStartupFeatureFlags(`?twPlusPayloadFormats=${value}`).payloadFormats, false);
    }
});

test('editing the project URI defaults on with the loader and supports explicit opt-out', () => {
    assert.equal(readWebStartupFeatureFlags('').manualProjectURI, true);
    assert.equal(readWebStartupFeatureFlags('?twPlusManualProjectURI=1').manualProjectURI, true);
    for (const value of ['0', '', 'invalid']) {
        assert.equal(readWebStartupFeatureFlags(`?twPlusManualProjectURI=${value}`).manualProjectURI, false);
    }
    assert.equal(readWebStartupFeatureFlags('?twPlusManualProjectURI=1&twPlusExtensionLoader=0').manualProjectURI, false);
});

test('Stage code prewarming is enabled by default and can be disabled at startup', () => {
    assert.equal(readWebStartupFeatureFlags().stageCodePrewarm, true);
    assert.equal(readWebStartupFeatureFlags('?twPlusStageCodePrewarm=0').stageCodePrewarm, false);
});

test('new SB3 format selection is opt-in and requires project tools', () => {
    assert.equal(readWebStartupFeatureFlags().newProjectSb3Format, false);
    assert.equal(readWebStartupFeatureFlags('?twPlusNewProjectSb3Format=1').newProjectSb3Format, true);
    assert.equal(readWebStartupFeatureFlags('?twPlusNewProjectSb3Format=0').newProjectSb3Format, false);
    for (const value of ['0', '', 'invalid']) {
        const search = `?twPlusProjectTools=${value}&twPlusNewProjectSb3Format=1`;
        assert.equal(readWebStartupFeatureFlags(search).newProjectSb3Format, false);
    }
});
