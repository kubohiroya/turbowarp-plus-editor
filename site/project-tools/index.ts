import {layoutPreference} from '../editor-layout/config.ts';
import {createProjectTools} from '@kubohiroya/turbowarp-plus-editor-workbench/project-tools';
import {plusCatalog} from '../plus-catalog.ts';
import {plusTrustedCatalog} from '../trusted-extensions.ts';
import {installProjectProperties} from './properties.ts';
import {createProjectDialogs} from './dialog.ts';
import {installEditorExtensionHost} from '../extension-host/editor-host.ts';
import {installHostServices} from '@kubohiroya/turbowarp-extension-loader/scratch-vm/runtime';
import {createSharedProjectParser, editorProjectArchives} from '@kubohiroya/turbowarp-extension-loader/shared-project-archive';
import {useNativeProjectCompression} from '@kubohiroya/turbowarp-plus-editor-workbench/native-project-compression';
import {useFastRendererReadback} from '@kubohiroya/turbowarp-plus-editor-workbench/renderer-readback';
import {keepRestorationSilent} from '@kubohiroya/turbowarp-plus-editor-workbench/project-restoration';
import {limitDragSelection} from '@kubohiroya/turbowarp-plus-editor-workbench/stage-drag';
import {installBlockImportReceipts} from '@kubohiroya/turbowarp-plus-editor-script-transfer';
import {trackCostumeImages} from '@kubohiroya/turbowarp-plus-editor-code-views/asset-edit-session';
import {MANUAL_PROJECT_URI_ENABLED, PROJECT_TOOLS_ENABLED} from './config.ts';
import {readWebStartupFeatureFlags} from '../startup-feature-flags.ts';
import {installProjectOpenTabs} from '@kubohiroya/turbowarp-plus-editor-workbench/project-open-tabs';
import {extensionLoadErrors} from '../extension-host/load-errors.ts';
import {setFullScreen, setPlayer} from '@tw-plus/gui-mode';
import '@kubohiroya/turbowarp-plus-editor-workbench/project-catalog.css';

declare const __TW_PLUS_PROJECT_PARSER__: Parameters<typeof createSharedProjectParser>[0] | undefined;
declare const __TW_PLUS_PROJECT_VALIDATOR__: Parameters<typeof createSharedProjectParser>[1];
declare const __TW_PLUS_VM_SB3__: Parameters<typeof installBlockImportReceipts>[1]['sb3'] | undefined;
declare const __TW_PLUS_VM_NEW_BLOCK_IDS__: Parameters<typeof installBlockImportReceipts>[1]['newBlockIds'];

const tools = createProjectTools({
    extensionCatalog: plusCatalog,
    locatePublishedExtension: code => plusTrustedCatalog.publishedURL(code),
    layoutPreference,
    installEditorExtensionHost, installProjectProperties, createProjectDialogs, editorProjectArchives,
    projectToolsEnabled: PROJECT_TOOLS_ENABLED, manualProjectURIEnabled: MANUAL_PROJECT_URI_ENABLED,
    readStartupFlags: readWebStartupFeatureFlags,
    catalogEnvironment(document) {
        const store = (document.defaultView as Window & {ReduxStore?: {
            getState(): {scratchGui: {tw: {fileHandle?: FileSystemFileHandle}; projectChanged: boolean}};
            subscribe(listener: () => void): () => void;
        }})?.ReduxStore;
        return store && {readFile: () => store.getState().scratchGui.tw.fileHandle ?? null,
            isDirty: () => store.getState().scratchGui.projectChanged,
            subscribeLocation: listener => store.subscribe(listener)};
    },
    projectLoadState(document) {
        const store = (document?.defaultView as Window & {ReduxStore?: {
            getState(): {scratchGui: {projectState: {loadingState: string}; mode: {isEmbedded: boolean}; vmStatus: {running: boolean}}};
            subscribe(listener: () => void): () => void;
            dispatch(action: unknown): void;
        }})?.ReduxStore;
        return store && {
            current: () => store.getState().scratchGui.projectState.loadingState,
            isShown: () => store.getState().scratchGui.projectState.loadingState === 'SHOWING_WITHOUT_ID',
            subscribe: listener => store.subscribe(listener),
            tutorialPlayer: 'embed.html',
            isEmbedded: () => store.getState().scratchGui.mode.isEmbedded,
            isRunning: () => store.getState().scratchGui.vmStatus.running,
            setScreenMode: mode => {
                store.dispatch(setPlayer(mode === 'player'));
                store.dispatch(setFullScreen(mode === 'fullscreen'));
            }
        };
    }
});

export const {projectScreenState, canStartSpriteDrag, canSelectStageSprite, loadedProjectTitle, restoreProjectTitle,
    isProjectLoading, subscribeProjectLoad,
    projectSaveName, setProjectSaveName, createFolderFromCurrentProject, projectFileActions, projectCreation,
    renderFileMenu, projectToolsOwnKeyEvent, bindProjectCatalogFolder, projectCatalog, projectFileOpened, cacheManagerProject,
    projectFormatSource, prepareProjectSb3Save, projectSb3Saved, bindAssetPublication} = tools;
export const installProjectToolsHost: typeof tools.installProjectToolsHost = (vm, settings = {}, ...args) => {
    // The packages below use these parts of the VM, so they come first.
    installHostServices(vm);
    installBlockImportReceipts(vm, typeof __TW_PLUS_VM_SB3__ === 'undefined' ? undefined :
        {sb3: __TW_PLUS_VM_SB3__, newBlockIds: __TW_PLUS_VM_NEW_BLOCK_IDS__});
    useNativeProjectCompression(vm);
    useFastRendererReadback(vm);
    keepRestorationSilent(vm);
    const host = tools.installProjectToolsHost(vm, settings, ...args);
    trackCostumeImages(vm);
    limitDragSelection(vm, canSelectStageSprite);
    if (typeof __TW_PLUS_PROJECT_PARSER__ !== 'undefined') {
        vm.projectParser = createSharedProjectParser(__TW_PLUS_PROJECT_PARSER__, __TW_PLUS_PROJECT_VALIDATOR__);
    }
    const document = settings.document ?? globalThis.document;
    const store = document?.defaultView?.ReduxStore;
    const dispose = store && installProjectOpenTabs(vm, {document,
        locale: () => settings.getLocale?.() ?? settings.locale ?? 'en',
        ready: () => store.getState().scratchGui.projectState.loadingState.startsWith('SHOWING_'),
        subscribe: listener => store.subscribe(listener), isCancelled: error => extensionLoadErrors.isCancelled(error),
        setLoading: visible => store.dispatch({type: `scratch-gui/modals/${visible ? 'OPEN_MODAL' : 'CLOSE_MODAL'}`,
            modal: 'loadingProject'})});
    return {...host, dispose() {dispose?.(); return host.dispose();}};
};
