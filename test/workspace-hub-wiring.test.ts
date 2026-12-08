import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlusIntegration} from '../site/plus-integration.ts';
import {connectWorkspaceHub, workspaceHubOptions, workspaceHubWorkerUrl} from '../site/workspace-hub.ts';

// The workspace hub's own behaviour is tested in its package; this checks only the wiring
// (workspace-hub detailed design 8.2, PE-02 and PE-06; PE-08 is in project-tools/host.test.cts).

const fileHandle = {kind: 'file'};
const folder = {kind: 'directory'} as unknown as FileSystemDirectoryHandle;
const page = (extra: object = {}) => {
    const listeners = new Set<() => void>();
    const state = {scratchGui: {tw: {fileHandle}, projectState: {projectId: '123'}, projectTitle: 'Title'}};
    const store = {getState: () => state, subscribe(listener: () => void) { listeners.add(listener); return () => listeners.delete(listener); }};
    const document = {baseURI: 'https://plus.example/editor/', defaultView: {ReduxStore: store, ...extra}} as unknown as Document;
    return {document, listeners};
};
const reads = (document?: Document) => ({document, getLocale: () => 'ja', readFolderHandle: () => folder, version: '0.1.0'});

test('the hub reads the GUI store and the folder, and its worker is the pinned version under static', () => {
    const {document, listeners} = page();
    const options = workspaceHubOptions(reads(document))!;
    assert.equal(options.workerUrl.href, 'https://plus.example/editor/static/workspace-hub/0.1.0/hub-worker.js');
    assert.equal(options.readFileHandle(), fileHandle);
    assert.equal(options.readFolderHandle(), folder);
    assert.equal(options.readUrlProjectId(), '123');
    assert.equal(options.readTitle(), 'Title');
    assert.equal(options.getLocale(), 'ja');
    const stop = options.subscribe(() => {});
    assert.equal(listeners.size, 1);
    stop();
    assert.equal(listeners.size, 0);
});

test('Desktop, a page without the GUI store and a build without the worker work alone (PE-06)', () => {
    const installed: unknown[] = [];
    const install = ((vm: unknown) => { installed.push(vm); return {dispose() {}}; }) as Parameters<typeof connectWorkspaceHub>[2];
    const vm = {runtime: {on() {}}};
    assert.equal(connectWorkspaceHub(vm, reads(page({EditorPreload: {}}).document), install), null);
    assert.equal(connectWorkspaceHub(vm, reads({baseURI: 'https://plus.example/', defaultView: {}} as unknown as Document), install), null);
    assert.equal(connectWorkspaceHub(vm, reads(undefined), install), null);
    assert.equal(workspaceHubWorkerUrl(page().document), null, 'Node has no build-defined version');
    assert.deepEqual(installed, []);
});

test('installExtensionHost joins the hub with the VM and its dispose removes both (PE-02)', () => {
    const calls: string[] = [];
    const vm = {};
    const {document} = page();
    let received: Parameters<NonNullable<Parameters<typeof createPlusIntegration>[0]['workspaceHub']>>[1] | undefined;
    const integration = createPlusIntegration({
        mountEditor: () => null,
        registerGuide: () => true,
        actorState: {register: () => null, attach: async () => null},
        installExtensionHost: () => ({dispose() { calls.push('host'); }, other: 1}),
        workspaceHub: (receivedVm, options) => {
            assert.equal(receivedVm, vm);
            received = options;
            return {dispose() { calls.push('hub'); }};
        }
    });
    const host = integration.installExtensionHost(vm, {document, getLocale: () => 'ja'}) as {dispose(): void; other: number};
    assert.equal(received?.document, document);
    assert.equal(received?.getLocale(), 'ja');
    assert.equal(host.other, 1);
    host.dispose();
    assert.deepEqual(calls, ['hub', 'host']);
});

test('where the tab works alone, installExtensionHost returns the host unchanged (PE-06)', () => {
    const host = {dispose() {}};
    const integration = createPlusIntegration({
        mountEditor: () => null, registerGuide: () => true,
        actorState: {register: () => null, attach: async () => null},
        installExtensionHost: () => host, workspaceHub: () => null
    });
    assert.equal(integration.installExtensionHost({}, {}), host);
});
