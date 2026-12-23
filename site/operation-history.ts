import {createWebPanelHost} from './editor-layout/desktop-panel-host.ts';

declare const __TW_PLUS_PANEL_HOST__: {
    createPanelHost(vm: object, doc: Document, popup: unknown): unknown;
};
import {connectionFor} from '@kubohiroya/turbowarp-plus-editor-project-model/project-search-connections';

declare const __TW_PLUS_HISTORY__: {
    connectOperationHistory(vm: object, doc: Document, ports: object): () => void;
    openInspector?(doc: Document, mode: 'tab' | 'window' | 'drawer'): void;
    openHistory(doc: Document): void;
    historyTitle(locale: string): string;
};
declare const __TW_PLUS_TRACE__: {TraceSession: unknown; createHistory: unknown};
declare const __TW_PLUS_PLAYBACK__: {mountPlayback: unknown};

const enabled = (search = globalThis.location?.search) =>
    typeof __TW_PLUS_HISTORY__ !== 'undefined' && new URLSearchParams(search).get('twPlusHistory') !== '0';

export function installHistory(vm, search?: string) {
    if (!enabled(search) || typeof document === 'undefined') return;
    return __TW_PLUS_HISTORY__.connectOperationHistory(vm, document, {
        panel: typeof __TW_PLUS_PANEL_HOST__ === 'undefined' ? undefined :
            __TW_PLUS_PANEL_HOST__.createPanelHost(vm, document, createWebPanelHost('inspector', 480, 680)),
        TraceSession: __TW_PLUS_TRACE__.TraceSession,
        createHistory: __TW_PLUS_TRACE__.createHistory,
        mountPlayback: __TW_PLUS_PLAYBACK__.mountPlayback,
        workspace: () => connectionFor(vm.runtime as never).navigation?.replacementContext?.()?.workspace ??
            window.ScratchBlocks?.getMainWorkspace?.()
    });
}

export const inspectorCommand = () => enabled() && typeof __TW_PLUS_PANEL_HOST__ !== 'undefined' &&
    __TW_PLUS_HISTORY__.openInspector ? (mode: 'tab' | 'window' | 'drawer') =>
        __TW_PLUS_HISTORY__.openInspector(document, mode) : undefined;

export const historyButton = (create: typeof import('react').createElement, locale: string) =>
    enabled() && !inspectorCommand() && create('button', {type: 'button', className: 'tw-operation-launcher',
        onClick: () => __TW_PLUS_HISTORY__.openHistory(document)}, __TW_PLUS_HISTORY__.historyTitle(locale));
