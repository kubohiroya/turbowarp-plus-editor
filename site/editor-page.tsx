import React from 'react';
import {updateBrowserTabTitle} from '@kubohiroya/turbowarp-plus-editor-workbench/browser-tab-title';
import {projectView} from '@kubohiroya/turbowarp-plus-editor-workbench/project-view';

declare const __TW_PLUS_EDITOR_INTERFACE__: React.ComponentType<{onUpdateProjectTitle(title?: string): void}>;
declare const __TW_PLUS_EDITOR_RENDER__: (children: React.ReactElement) => void;
declare const __TW_PLUS_REVISION_GUI__: React.ComponentType<Record<string, unknown>>;
declare const __TW_PLUS_REVISION_APP_STATE__: (gui: typeof __TW_PLUS_REVISION_GUI__) => typeof __TW_PLUS_REVISION_GUI__;
declare const __TW_PLUS_REVISION_BLOCKLY__: {load(): Promise<unknown>};
declare const __TW_PLUS_REVISION_PROJECT_STATE__: {
    requestProjectUpload(state: string): unknown;
    onLoadedProject(state: string, canSave: boolean, success: boolean): unknown;
};
declare const __TW_PLUS_CONNECT_BLOCKS__: (vm: unknown) => unknown;
declare const __TW_PLUS_DYNAMIC_BLOCK__: (...args: unknown[]) => unknown;
declare const __TW_PLUS_THEME__: {light: unknown};

// The web editor's page. The GUI supplies the parts; the Workbench owns the tab title and the project view.
const store = () => (window as unknown as {ReduxStore: {
    getState(): {scratchGui: {projectState: {loadingState: string}}};
    dispatch(action: unknown): void;
}}).ReduxStore;
const loadingState = () => store().getState().scratchGui.projectState.loadingState;
const viewer = projectView({
    Player: __TW_PLUS_REVISION_APP_STATE__(__TW_PLUS_REVISION_GUI__),
    basePath: process.env.ROOT,
    loadBlocks: vm => __TW_PLUS_REVISION_BLOCKLY__.load().then(() => __TW_PLUS_CONNECT_BLOCKS__(vm)),
    dynamicBlock: (blocks, category, entry, opcode) =>
        __TW_PLUS_DYNAMIC_BLOCK__(blocks, category, entry, opcode, __TW_PLUS_THEME__.light),
    loading: () => store().dispatch(__TW_PLUS_REVISION_PROJECT_STATE__.requestProjectUpload(loadingState())),
    loaded: success => store().dispatch(__TW_PLUS_REVISION_PROJECT_STATE__.onLoadedProject(loadingState(), false, success))
});
const Interface = __TW_PLUS_EDITOR_INTERFACE__;
__TW_PLUS_EDITOR_RENDER__(viewer || <Interface onUpdateProjectTitle={updateBrowserTabTitle} />);
