import {createWebPanelHost} from './editor-layout/desktop-panel-host.ts';

declare const __TW_PLUS_PANEL_HOST__: {
    createPanelHost(vm: object, doc: Document, popup: unknown): unknown;
    showPanelNotice?(doc: Document, text: string, ja: boolean): () => void;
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
    if (typeof document === 'undefined') return;
    const notify = (text: string, japanese: boolean) => typeof __TW_PLUS_PANEL_HOST__ !== 'undefined' &&
        __TW_PLUS_PANEL_HOST__.showPanelNotice?.(document, text, japanese);
    // A lesson may still offer observation when this editor was opened with
    // observation disabled. Acknowledge that action instead of silently ignoring it.
    if (!enabled(search)) {
        const unavailable = () => {
            const locale = new URLSearchParams(search ?? globalThis.location?.search).get('lang') ||
                document.documentElement.lang || navigator.language;
            const ja = /^ja/.test(locale);
            notify(ja ? 'このEditorでは観察機能を利用できません。対応するEditorで作品を開いてください。' :
                'Observation is unavailable in this editor. Open the project in an editor with the inspector enabled.', ja);
        };
        vm.runtime?.on?.('TW_INSPECT_DATA', unavailable);
        return () => vm.runtime?.off?.('TW_INSPECT_DATA', unavailable);
    }
    return __TW_PLUS_HISTORY__.connectOperationHistory(vm, document, {
        panel: typeof __TW_PLUS_PANEL_HOST__ === 'undefined' ? undefined :
            __TW_PLUS_PANEL_HOST__.createPanelHost(vm, document, createWebPanelHost('inspector', 480, 680)),
        notify,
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
