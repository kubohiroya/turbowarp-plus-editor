/**
 * The workspace hub (turbowarp-plus-editor#991): tabs of this origin share which project each has
 * open, arbitrate saves and share copied scripts through a SharedWorker. The package owns all of
 * it, wording included; this hands it the GUI's state to read and where the build put its worker.
 * Desktop is outside stage 1, so a window with the Desktop preload works alone as before.
 * Rollback: revert this wiring. Without it every tab works alone, as before.
 */
import {
    installWorkspaceHub, sharedScriptClipboard, withFolderSaveArbitration, withSaveArbitration
} from '@kubohiroya/turbowarp-plus-editor-workspace-hub';
import type {InstallWorkspaceHubOptions, VmLike} from '@kubohiroya/turbowarp-plus-editor-workspace-hub';

export {sharedScriptClipboard, withFolderSaveArbitration, withSaveArbitration};

// The build copies the package's worker to static/workspace-hub/<version>/ and defines the version.
declare const __TW_PLUS_WORKSPACE_HUB_VERSION__: string | undefined;

interface GuiStore {
    getState(): {scratchGui: {
        tw: {fileHandle?: FileSystemFileHandle | null};
        projectState: {projectId?: string | null};
        projectTitle?: string;
    }};
    subscribe(listener: () => void): () => void;
}
type HubWindow = Window & {ReduxStore?: GuiStore; EditorPreload?: unknown};

export interface WorkspaceHubReads {
    document?: Document;
    getLocale: () => string;
    readFolderHandle: () => FileSystemDirectoryHandle | null;
    version?: string;
}

/** Where the worker is served, or null when the build did not copy it. */
export const workspaceHubWorkerUrl = (document: Document,
    version = typeof __TW_PLUS_WORKSPACE_HUB_VERSION__ === 'string' ? __TW_PLUS_WORKSPACE_HUB_VERSION__ : undefined) =>
    version ? new URL(`static/workspace-hub/${version}/hub-worker.js`, document.baseURI) : null;

/** The hub's options read from the GUI's store, or null where the tab works alone. */
export const workspaceHubOptions = ({document, getLocale, readFolderHandle, version}: WorkspaceHubReads):
    InstallWorkspaceHubOptions | null => {
    const view = document?.defaultView as HubWindow | null | undefined;
    const store = view?.ReduxStore;
    const workerUrl = document && workspaceHubWorkerUrl(document, version);
    if (!document || !store || !workerUrl || view.EditorPreload) return null;
    const gui = () => store.getState().scratchGui;
    return {
        document, workerUrl, getLocale, readFolderHandle,
        readFileHandle: () => gui().tw.fileHandle ?? null,
        readUrlProjectId: () => gui().projectState.projectId ?? null,
        readTitle: () => gui().projectTitle,
        subscribe: listener => store.subscribe(listener)
    };
};

/** Join this VM's tab to the hub; null where it works alone. */
export const connectWorkspaceHub = (vm: VmLike, reads: WorkspaceHubReads, install = installWorkspaceHub) => {
    const options = workspaceHubOptions(reads);
    return options && install(vm, options);
};
