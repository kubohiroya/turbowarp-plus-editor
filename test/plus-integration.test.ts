import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

import {createPlusIntegration, plusIntegration} from '../site/plus-integration.ts';

const service = () => ({
    api: {addButton() {throw new Error('Unexpected control registration');}},
    recordActions: {addButton() {throw new Error('Unexpected record action');}},
    recordActionsSnapshot: () => [],
    setDebuggerButton: () => {},
    debuggerButton: () => null,
    onDebuggerUnread: () => () => {},
    setRecordButton: () => {},
    recordButton: () => null,
    placePanel: () => {},
    panel: () => null,
    snapshot: () => [],
    extensionSettings: () => [],
    subscribe: () => () => true,
    clear: () => {}
});

const fixture = () => {
    const mounted: Record<string, unknown>[] = [];
    const disposals: string[] = [];
    const integration = createPlusIntegration({
        mountEditor: (options: Record<string, unknown>) => {
            mounted.push(options);
            return {dispose: () => disposals.push('editor')};
        },
        stageControls: () => service(),
        actorState: {register: () => null, attach: async () => null}
    });
    return {integration, mounted, disposals};
};

const DOCK = Symbol.for('@kubohiroya/turbowarp-app-shell/runtime-controls-dock/v1');
const hostDocument = () => ({} as unknown as Document & Record<symbol, unknown>);

const context = (vm: object = {}, doc = hostDocument()) => ({
    vm,
    locale: 'ja',
    document: doc as unknown as Document,
    getBlockly: async () => ({blockly: true}),
    getMessages: () => ({})
});

test('the document editor receives the external editor port of the Desktop host only', () => {
    const externalEditor = {};
    const listeners = {addEventListener: () => {}, removeEventListener: () => {}};
    for (const [view, expected] of [
        [undefined, undefined], [listeners, undefined],
        [{...listeners, EditorPreload: {externalEditor: null}}, undefined],
        [{...listeners, EditorPreload: {externalEditor}}, externalEditor]
    ] as const) {
        const {integration, mounted} = fixture();
        const attachment = integration.attachToWorkspace(context({}, {defaultView: view} as never));
        assert.equal(mounted[0]!.externalEditor, expected);
        attachment?.dispose();
    }
});

test('Guide receives the existing workspace context and is disposed with the attachment', () => {
    const received: Record<string, unknown>[] = [];
    let disposed = 0;
    const integration = createPlusIntegration({
        mountEditor: () => ({dispose() {}}),
        stageControls: () => service(),
        attachGuide: options => {
            received.push({...options});
            return {guide: null, ready: Promise.resolve(false), dispose() {disposed++;}};
        }
    });
    const options = context();
    const attachment = integration.attachToWorkspace(options);
    assert.equal(received.length, 1);
    assert.equal(received[0]!.vm, options.vm);
    assert.equal(received[0]!.document, options.document);
    assert.equal(received[0]!.getBlockly, options.getBlockly);
    assert.equal(received[0]!.locale, options.locale);
    attachment.dispose();
    assert.equal(disposed, 1);
});

test('the recorder is attached before the guide, with the record actions of the same VM', () => {
    const calls: string[] = [];
    const bar = service();
    const attach = (name: string) => () => {calls.push(name); return {dispose() {calls.push(name + ' disposed');}};};
    const integration = createPlusIntegration({
        mountEditor: () => ({dispose() {}}),
        stageControls: () => bar,
        attachScreenRecorder: options => {
            assert.equal(options.controls, bar.recordActions);
            const recording = {active: () => false, subscribe: () => () => {}};
            return {recording, open() {}, ...attach('recorder')()};
        },
        attachGuide: () => ({guide: null, ready: Promise.resolve(false), ...attach('guide')()})
    });
    const attachment = integration.attachToWorkspace(context());
    assert.deepEqual(calls, ['recorder', 'guide']);
    attachment.dispose();
    assert.ok(calls.includes('recorder disposed'));
});

test('Guide and actor state are registered before the extension host can start loading a project', () => {
    const calls: string[] = [];
    const vm = {};
    const host = {dispose() {}};
    let getLocale: (() => string | undefined) | undefined;
    const integration = createPlusIntegration({
        mountEditor: () => null,
        registerGuide: received => {assert.equal(received, vm); calls.push('guide'); return true;},
        actorState: {
            register: (received, options) => {
                assert.equal(received, vm); calls.push('actor-state'); getLocale = options.getLocale; return null;
            },
            attach: async () => null
        },
        installExtensionHost: received => {assert.equal(received, vm); calls.push('host'); return host;}
    });
    let locale = 'en';
    assert.equal(integration.installExtensionHost(vm, {getLocale: () => locale}), host);
    assert.deepEqual(calls, ['guide', 'actor-state', 'host']);
    locale = 'ja';
    assert.equal(getLocale?.(), 'ja');
});

test('PE-02: the workspace hub is installed with the extension host for the same VM and disposed with it', () => {
    const calls: string[] = [];
    const vm = {};
    const options = {getLocale: () => 'ja'};
    const integration = createPlusIntegration({
        mountEditor: () => null,
        registerGuide: () => true,
        actorState: {register: () => null, attach: async () => null},
        installExtensionHost: () => ({loaded: true, dispose: () => calls.push('host')}),
        workspaceHub: (received, given) => {
            assert.equal(received, vm);
            assert.equal(given, options);
            return {dispose: () => calls.push('hub')};
        }
    });
    const host = integration.installExtensionHost(vm, options) as {loaded: boolean; dispose(): void};
    assert.equal(host.loaded, true);
    host.dispose();
    assert.deepEqual(calls, ['hub', 'host']);
});

test('making one project together is on unless its startup argument turns it off, and needs the workspace hub (#1073)', async () => {
    const {readWebStartupFeatureFlags} = await import('../config/web-startup-feature-flags.ts');
    for (const search of ['?twPlusCoCreation=', '?twPlusCoCreation=0', '?twPlusCoCreation=true']) {
        assert.equal(readWebStartupFeatureFlags(search).coCreation, false, search);
    }
    for (const search of ['', '?twPlusCoCreation=1', '?twPlusCoCreationJoin=rear']) {
        assert.equal(readWebStartupFeatureFlags(search).coCreation, true, search);
    }
    for (const connected of [true, false]) {
        const calls: string[] = [];
        const integration = createPlusIntegration({
            mountEditor: () => null,
            registerGuide: () => true,
            actorState: {register: () => null, attach: async () => null},
            installExtensionHost: () => ({dispose: () => calls.push('host disposed')}),
            workspaceHub: () => {
                calls.push('hub');
                return connected ? {dispose: () => calls.push('hub disposed')} : undefined;
            },
            coCreationPanel: () => {
                calls.push('together');
                return {dispose: () => calls.push('together disposed')};
            }
        });
        (integration.installExtensionHost({}, {}) as {dispose(): void}).dispose();
        assert.deepEqual(calls, connected ? ['hub', 'together', 'together disposed', 'hub disposed', 'host disposed'] : ['hub', 'host disposed']);
    }
});

test('PE-06: a page without the GUI store connects nothing and the extension host is returned as it is', async () => {
    const {plusWorkspaceHub} = await import('../site/plus-integration.ts');
    assert.equal(plusWorkspaceHub({}, {document: {defaultView: {}} as unknown as Document}), undefined);
});

test('Git version archive pages never connect their VM to the workspace hub (#1052)', async () => {
    const {plusWorkspaceHub, isIsolatedGitVersionDocument} = await import('../site/plus-integration.ts');
    const isolated = {
        location: new URL('https://example.invalid/turbowarp-plus-editor/git-project-preview.html?lang=ja'),
        defaultView: {get ReduxStore() {throw new Error('An isolated VM must not read the live GUI store');}}
    } as unknown as Document;
    assert.equal(isIsolatedGitVersionDocument(isolated), true);
    assert.equal(plusWorkspaceHub({}, {document: isolated}), undefined);
    // Normal editor URLs (including embeds and lookalike query values) retain the hub.
    for (const pathname of ['editor.html', 'player.html', 'editor.html?next=git-project-preview.html']) {
        assert.equal(isIsolatedGitVersionDocument({
            location: new URL(pathname, 'https://example.invalid/')
        } as unknown as Document), false);
    }
});

test('the lesson panel never connects its VM to the workspace hub', async () => {
    const {plusWorkspaceHub, isTutorialPanelDocument} = await import('../site/plus-integration.ts');
    const page = (search: string, framed: boolean) => {
        const view = {get ReduxStore() {throw new Error('The lesson panel must not read the GUI store');}} as Record<string, unknown>;
        view.parent = framed ? {} : view;
        return {location: new URL(`https://example.invalid/embed.html${search}`), defaultView: view} as unknown as Document;
    };
    const panel = page('?project_url=lesson.sb3&twPlusTutorialPanel=1', true);
    assert.equal(isTutorialPanelDocument(panel), true);
    assert.equal(plusWorkspaceHub({}, {document: panel}), undefined);
    // The editor beside the panel, other embeds and a page opened on its own retain the hub.
    assert.equal(isTutorialPanelDocument(page('?tutorial_url=lesson.sb3', false)), false);
    assert.equal(isTutorialPanelDocument(page('?project_url=lesson.sb3', true)), false);
    assert.equal(isTutorialPanelDocument(page('?twPlusTutorialPanel=1', false)), false);
});

test('the actor-state blocks are attached with the VM, the locale and the Scratch Blocks of the workspace', () => {
    const attached: unknown[][] = [];
    const integration = createPlusIntegration({
        mountEditor: () => ({dispose() {}}),
        stageControls: () => service(),
        actorState: {register: () => null, attach: async (vm, options) => {attached.push([vm, options]); return null;}}
    });
    const options = context();
    integration.attachToWorkspace(options).dispose();
    assert.deepEqual(attached, [[options.vm, {locale: 'ja', getBlockly: options.getBlockly}]]);
});

// There is no startup switch: the editor is always mounted, next to the dock. Whether a hat gets
// its file icon is decided inside the document editor by whether a registered provider owns its
// document, so a project without one still looks like upstream TurboWarp.
test('the document editor is always mounted, with the dock', () => {
    const {integration, mounted, disposals} = fixture();
    const doc = hostDocument();
    const attachment = integration.attachToWorkspace(context({}, doc));
    assert.equal(mounted.length, 1);
    assert.equal(typeof doc[DOCK], 'object');
    attachment.dispose();
    assert.deepEqual(disposals, ['editor']);
    assert.equal(doc[DOCK], undefined);
});

test('the editor is mounted with the VM, the locale and the document the fork passed', async () => {
    const {integration, mounted, disposals} = fixture();
    const vm = {};
    const attachment = integration.attachToWorkspace(context(vm));
    assert.equal(mounted.length, 1);
    assert.equal(mounted[0]!.vm, vm);
    assert.equal(mounted[0]!.language, 'ja');
    const getScratch = mounted[0]!.getScratch as () => {vm: object; gui: {getBlockly: () => Promise<unknown>}};
    assert.equal(getScratch().vm, vm);
    assert.deepEqual(await getScratch().gui.getBlockly(), {blockly: true});
    attachment!.dispose();
    assert.deepEqual(disposals, ['editor']);
});

// Whether a document's source location can be changed is the provider's decision, made inside the
// document editor; the Editor passes no flag of its own for it.
test('the editor is mounted without a source-location flag', () => {
    const {integration, mounted} = fixture();
    integration.attachToWorkspace(context());
    assert.equal('documentSources' in mounted[0]!, false);
});

// The real integration is the same shape, built from the package.
test('this distribution supplies the workspace attachment point', () => {
    const supplied = plusIntegration();
    assert.equal(typeof supplied, 'object');
    assert.equal(typeof supplied.attachToWorkspace, 'function');
});

// The runner waits only for the addons named here, so this list is what keeps the block editor
// from attaching to FieldDropdown methods that are about to be replaced.
test('this distribution names the addon whose startup the block editor depends on', () => {
    assert.deepEqual(plusIntegration().awaitStartupAddons, ['editor-searchable-dropdowns']);
    const built = createPlusIntegration({mountEditor: () => ({dispose () {}})});
    assert.deepEqual(built.awaitStartupAddons, ['editor-searchable-dropdowns']);
});

// app-shell shares one dock per document. The Editor says "use mine" before any extension asks,
// and must leave an existing one alone rather than stranding the controls already on it.
test('the dock is installed for the document and removed again on dispose', () => {
    const {integration} = fixture();
    const doc = hostDocument();
    const attachment = integration.attachToWorkspace(context({}, doc));
    const dock = doc[DOCK] as {stageControls: unknown; placePanel: unknown; subscribe: unknown};
    assert.equal(typeof dock.placePanel, 'function');
    assert.equal(typeof dock.subscribe, 'function');
    assert.ok(dock.stageControls);
    attachment.dispose();
    assert.equal(doc[DOCK], undefined);
});

test('a dock already on the document is left as it is', () => {
    const {integration} = fixture();
    const doc = hostDocument();
    const existing = {marker: true};
    doc[DOCK] = existing;
    const attachment = integration.attachToWorkspace(context({}, doc));
    assert.equal(doc[DOCK], existing);
    attachment.dispose();
    assert.equal(doc[DOCK], existing, 'disposing must not remove a dock it did not install');
});

// One attachment failing must not keep the others from being released.
test('every attachment is released even when one throws', () => {
    const released: string[] = [];
    const integration = createPlusIntegration({
        mountEditor: () => ({dispose () {
            released.push('editor');
            throw new Error('editor dispose failed');
        }}),
        stageControls: () => service()
    });
    const doc = hostDocument();
    const attachment = integration.attachToWorkspace(context({}, doc));
    assert.throws(() => attachment.dispose(), /editor dispose failed/);
    assert.deepEqual(released, ['editor']);
    assert.equal(doc[DOCK], undefined, 'the dock was still removed');
});

test('this distribution supplies the extension host and the library tab the GUI renders', async () => {
    const {plusIntegration} = await import('../site/plus-integration.ts');
    const supplied = plusIntegration() as Record<string, unknown>;
    // The GUI installs loading through this and renders the tab; what either does is decided here,
    // so a build that supplies neither leaves the editor with upstream's own library.
    assert.equal(typeof supplied.installExtensionHost, 'function');
    const tab = supplied.libraryTab as {tagProps: {tag: string; intlLabel: string}; render: unknown};
    assert.equal(tab.tagProps.tag, 'twplus');
    assert.equal(tab.tagProps.intlLabel, 'TurboWarp Plus');
    assert.equal(typeof tab.render, 'function');
    // Nothing is offered when this build says so, and the GUI then adds no tag at all.
    const {createPlusLibraryTab} = await import('../site/extension-library/tab.ts');
    assert.equal(createPlusLibraryTab({enabled: false}), null);
});


test('script transfer is always supplied and a host can supply its own entry points', () => {
    const supplied = plusIntegration().scriptTransfer as Record<string, unknown>;
    for (const name of ['attach', 'stageMenu', 'finalizeMenu']) assert.equal(typeof supplied[name], 'function');
    const scriptTransfer = {attach: () => null, stageMenu: () => null, finalizeMenu: items => items};
    const integration = createPlusIntegration({mountEditor: () => null, scriptTransfer});
    assert.equal(integration.scriptTransfer, scriptTransfer);
});

test('block texts are measured on a canvas before any block shape is drawn', () => {
    // Measured by SVG layout, the first opening of a stage of a few thousand blocks froze the page for
    // about a minute. Code Views owns the measurement; this distribution only installs it first.
    const site = fs.readFileSync('site/plus-integration.ts', 'utf8');
    assert.match(site, /from '@kubohiroya\/turbowarp-plus-editor-code-views\/block-text-width'/);
    assert.match(site, /registerBlockShapes \(ScratchBlocks\) \{\n(?:\s*\/\/.*\n)*\s*installCanvasTextWidth\(ScratchBlocks/);
    assert.match(site, /from '@kubohiroya\/turbowarp-plus-editor-code-views\/label-line-breaks'/);
    assert.match(site, /installCanvasTextWidth\(ScratchBlocks[^\n]*\n\s*installLabelLineBreaks\(ScratchBlocks\);/);
});

test('the pinned Workbench calls the exercise beside a lesson by name', () => {
    // Nothing on screen is marked ②, so a numbered hint would point at nothing.
    const session = fs.readFileSync('node_modules/@kubohiroya/turbowarp-plus-editor-workbench/dist/tutorial-session.js', 'utf8');
    assert.match(session, /左の画面は練習作品です。/);
    assert.doesNotMatch(session, /[①②]/);
});

test('the pinned Workbench shows the faces of SVG actors in a lesson chat', () => {
    // The lessons ship Pura and Moko as SVG; a PNG-only Workbench hides their faces.
    const chat = fs.readFileSync('node_modules/@kubohiroya/turbowarp-plus-editor-workbench/dist/tutorial-chat.js', 'utf8');
    assert.match(chat, /\['png', 'svg'\]\.includes\(asset\?\.dataFormat\)/);
});

test('the collaboration chat receives the GitHub connection of its own VM when local Git is enabled', async () => {
    const {projectFolderIssueLog} = await import('../site/project-folder-host.ts');
    assert.equal(typeof projectFolderIssueLog, 'function');
    const site = fs.readFileSync('site/plus-integration.ts', 'utf8');
    assert.match(site, /connectChatPanel\(vm, document, \{[^}]*issues: localGit \? projectFolderIssueLog\(vm\) : undefined/);
});
