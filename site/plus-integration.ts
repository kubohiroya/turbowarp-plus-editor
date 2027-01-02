import './styles/preview-reload.css';

/**
 * This distribution's features, consumed by its own GUI bridge.
 * The build injects site/gui-integration/index.ts through the existing GUI addon hooks module.
 * The fork contains no additional source files, views, tools, documents or tests.
 * No global is assigned: webpack resolves the optional value when it builds the bundle.
 */

import {
    mountDocumentEditor, registerDocumentSourceRootHatShape, type ExternalEditorPort
} from '@kubohiroya/turbowarp-plus-editor-document-editor';
import {installHostServices} from '@kubohiroya/turbowarp-extension-loader/scratch-vm/runtime';
import {registerQueryExtensions} from '@kubohiroya/turbowarp-plus-editor-workbench/query-host';
import {createStageGuideHost} from '@kubohiroya/turbowarp-plus-editor-guide/stage';
import {stageRuntime} from './extension-host/builtins.ts';
import {getDocumentWorkspace} from '@kubohiroya/turbowarp-plus-editor-workbench/sprite-tabs';
import {attachEditorGuide, installGuideExtension} from '@kubohiroya/turbowarp-plus-editor-guide/host';
import {Chat} from '@kubohiroya/turbowarp-plus-editor-chat';
import {installEditorProjectChat} from '@kubohiroya/turbowarp-chat';
import {attachRecorder, registerProjectRecorder} from '@kubohiroya/turbowarp-plus-editor-recorder';
import {attachActorStateExtension, registerActorStateExtension} from '@kubohiroya/turbowarp-plus-editor-actor-state';

import {attachScriptTransfer, createProjectJSONTransfer, stageTransferMenu, finalizeTransferMenu} from '@kubohiroya/turbowarp-plus-editor-script-transfer';
import {attachWindow, attachWorkspaceHub, coCreationRoom, installWorkspaceHub, shareSessionOf, undoProvider as workspaceHubUndo, sharedScriptClipboard, PACKAGE_VERSION as WORKSPACE_HUB_VERSION} from '@kubohiroya/turbowarp-plus-editor-workspace-hub';

// The GUI's action creator and the VM's asset loaders, injected by scripts/site/webpack.config.cts.
declare const __TW_PLUS_WORKSPACE_HUB_SET_CHANGED__: () => {type: string};
declare const __TW_PLUS_PROJECT_CHAT_RELAY__: string | null;
declare const __TW_PLUS_CHAT_RELAY__: string | null;
declare const __TW_PLUS_CHAT_INVITATION_PAGE__: string;
declare const __TW_PLUS_PROJECT_FOLDER_SET_UNCHANGED__: () => {type: string};
declare const __TW_PLUS_PROJECT_FOLDER_LOAD_COSTUME__: (...args: unknown[]) => Promise<unknown>;
declare const __TW_PLUS_PROJECT_FOLDER_LOAD_SOUND__: (...args: unknown[]) => Promise<unknown>;

import {createPlusBlockEditor, plusBlockEditorTranslations as blockEditorTranslations} from '@kubohiroya/turbowarp-extension-data-editor/plus';
import blockEditorStyles from '@kubohiroya/turbowarp-extension-data-editor/react/styles.css';
import '@kubohiroya/turbowarp-extension-data-editor/plus.css';

// The block editor's strings, capabilities and theme are the data editor's; this only hands it the stylesheet the GUI bundles.
const plusBlockEditor = createPlusBlockEditor({styles: blockEditorStyles});
declare const __TW_PLUS_ADDON_SETTINGS__: EventTarget & {setAddonEnabled(id: string, enabled: boolean): void};
import {installProjectToolsHost, projectScreenState, projectToolsOwnKeyEvent} from './project-tools/index.ts';
import {plusSecurityReview} from './extension-host/review.ts';
import {extensionLibraryTranslations} from '@kubohiroya/turbowarp-plus-editor-workbench/extension-file-menu';
import {extensionLoadErrors} from './extension-host/load-errors.ts';
import {createPlusLibraryTab} from './extension-library/tab.ts';
import {createPlusLibrary} from './extension-library/plus-library.tsx';
import {plusProjectPackager} from './packager/handoff.ts';

import {installControlsDock} from './controls-dock.ts';
import {followProjectFolder, keepProjectFolder, noteSharedProjectSave, projectFolderActions} from '@kubohiroya/turbowarp-plus-editor-project-folder';
import {attachProjectFolder, projectFolderDirectory} from './project-folder-host.ts';
import {attachProjectComparisonLink, attachProjectHistoryLink, createScratchBlocksDiffRenderer, showRepository} from '@kubohiroya/turbowarp-plus-editor-git';
import {fetchProjectUrl} from '@kubohiroya/turbowarp-plus-editor-workbench/project-url';
import JSZip from '@turbowarp/jszip';
import {webFontOwnsKeyEvent} from '@kubohiroya/turbowarp-plus-editor-fonts/web-fonts';
import getStageControls from '@kubohiroya/turbowarp-plus-editor-workbench/stage-controls';
import {installImeKeyInput} from '@kubohiroya/turbowarp-plus-editor-workbench/ime-key';
import {attachBreakpointMenu} from '@kubohiroya/turbowarp-plus-editor-workbench/debugger-breakpoints';
import {connectProjectSearchDocuments} from '@kubohiroya/turbowarp-plus-editor-project-model/project-search-connections';
import {plusCatalog} from './plus-catalog.ts';
import {plusTrustedExtensions} from './trusted-extensions.ts';
import {addonMessages} from './context-menu-icons/index.ts';
import {readWebStartupFeatureFlags} from './startup-feature-flags.ts';
import {connectPaletteVisibility, installHorizontalBlockPalette, suggestPaletteReplacements} from './horizontal-block-palette/index.ts';
import {attachAssetContextMenuIcons, installBlockContextMenuIcons} from './context-menu-icons/index.ts';
import {installPaletteDeletePreview} from './palette-delete-preview/index.ts';
import {installBlockArgumentText} from '@kubohiroya/turbowarp-plus-editor-code-views/block-argument-text';
import {installCleanUpComments} from '@kubohiroya/turbowarp-plus-editor-code-views/clean-up-comments';
import {attachArgumentLayout} from '@kubohiroya/turbowarp-plus-editor-code-views/argument-layout';
import {attachNamedCallAlignment} from '@kubohiroya/turbowarp-plus-editor-code-views/named-call-alignment';
import {attachSpriteCopyNotice} from '@kubohiroya/turbowarp-plus-editor-code-views/sprite-copy-notice';
import {attachSpriteRestoreHistory} from '@kubohiroya/turbowarp-plus-editor-code-views/sprite-restore-history';
import {attachTargetUndoHistory} from '@kubohiroya/turbowarp-plus-editor-code-views/target-undo-history';
import {isCodeWorkspace} from '@kubohiroya/turbowarp-plus-editor-code-views/code-workspace-registry';
import {attachVariableMerge} from '@kubohiroya/turbowarp-plus-editor-code-views/variable-merge';
import {installBlockNumberInput} from '@kubohiroya/turbowarp-plus-editor-code-views/block-number-input';
import {installCanvasTextWidth, type TextWidthScratchBlocks} from '@kubohiroya/turbowarp-plus-editor-code-views/block-text-width';
import {installLabelLineBreaks} from '@kubohiroya/turbowarp-plus-editor-code-views/label-line-breaks';
import {attachReviewNavigation, attachWorkspaceNavigation} from '@kubohiroya/turbowarp-plus-editor-workbench/workspace-navigation';

import {prepareLayoutChange, requestTutorialLayout} from '@kubohiroya/turbowarp-plus-editor-workbench/layout-preference';
import {layoutFlags, layoutPreference} from './editor-layout/config.ts';
import {createDesktopPanelHost, createWebPanelHost, listenPanelWindows} from './editor-layout/desktop-panel-host.ts';
import {decorateSurface} from './editor-backpack/surface-styles.ts';
import {connectPalettePanel, paletteCategoryIcons} from '@kubohiroya/turbowarp-plus-editor-workbench/palette-panel';
import {mountBlockPalette} from './horizontal-block-palette/index.ts';
import {resources as categoryArtwork} from '@tw-plus/gui-block-category-artwork';
import {offerDebugger} from '@kubohiroya/turbowarp-plus-editor-workbench/debugger-panel';
import {connectVariablePanel} from '@kubohiroya/turbowarp-plus-editor-workbench/variable-panel';
import {mountVariableTable} from '@kubohiroya/turbowarp-plus-editor-variable-table';
import {connectProblemsPanel} from '@kubohiroya/turbowarp-plus-editor-workbench/problems-panel';
import {connectServerCompilerPanel} from '@kubohiroya/turbowarp-plus-editor-workbench/server-compiler-panel';
import {mountServerCompiler} from '@kubohiroya/turbowarp-plus-editor-server-compiler';
import {connectPairPanel} from '@kubohiroya/turbowarp-plus-editor-workbench/pair-panel';
import {connectChatPanel} from '@kubohiroya/turbowarp-plus-editor-workbench/chat-panel';
import {connectCoCreationPanel} from '@kubohiroya/turbowarp-plus-editor-workbench/co-creation-panel';
import {showNotice} from '@kubohiroya/turbowarp-plus-editor-workbench/project-notice';
import {ARGUMENTS as CO_CREATION_ARGUMENTS, createCoCreationHome, createDecoder, withoutJoin} from '@kubohiroya/turbowarp-plus-editor-co-creation';
import {openProjectInNewTab} from '@kubohiroya/turbowarp-plus-editor-workbench/project-open-tabs';

const {standardLayout, workspaceMinimap} = layoutFlags;
const {paletteDeletePreview, paletteCategoryReorder, horizontalBlockPalette, localGit, gitRestoreVersion, coCreation} =
    readWebStartupFeatureFlags(typeof window === 'undefined' ? '' : window.location.search);

export const BLOCK_EDITOR_MODAL = 'blockEditorModal';

const desktopProjectTransfer = (document: Document, kind: 'script' | 'yaml') => {
    const host = document?.defaultView as Window & typeof globalThis & {EditorPreload?: {projectJSONTransfer?: boolean}};
    return host?.EditorPreload?.projectJSONTransfer === true ? createProjectJSONTransfer(host, kind) : undefined;
};

// TurboWarp Plus Desktop opens the working copies itself; a browser has no such port.
const desktopExternalEditor = (document: Document) =>
    (document?.defaultView as (Window & {EditorPreload?: {externalEditor?: ExternalEditorPort | null}}) | null | undefined)
        ?.EditorPreload?.externalEditor ?? undefined;

type HubStore = {
    getState(): {scratchGui: {tw: {fileHandle?: FileSystemFileHandle | null}; projectTitle: string;
        projectState: {projectId: string | null}}};
    subscribe(listener: () => void): () => void;
    dispatch(action: {type: string}): unknown;
};
type HubVm = {quit(): void; loadProject(json: string): Promise<unknown>; renderer?: {draw(): void} | null};

// The dedicated Git version page owns an isolated archive, not a live document.
// All its modes (player, observed playtest and temporary merge editor) exchange
// snapshots with the parent through the Git package, never through the hub.
export const isIsolatedGitVersionDocument = (document?: Document) =>
    document?.location?.pathname.split('/').pop() === 'git-project-preview.html';

// The lesson panel is an iframe of the player that only plays its lesson, so there is nothing to
// share. Its document has no focus while the exercise beside it is edited, which the hub's edit
// gate would take for another tab editing. The workbench package sets the parameter.
export const isTutorialPanelDocument = (document?: Document) => {
    const view = document?.defaultView;
    return !!view && view.parent !== view &&
        new URLSearchParams(document.location?.search).get('twPlusTutorialPanel') === '1';
};

/**
 * Connect one editing VM to the workspace hub (turbowarp-plus-editor#991). The package owns the hub,
 * the arbitration and its dialogs; this only hands it the GUI's reads. Without the GUI's store
 * (a page that is not the editor) nothing is connected and the tab works alone, as before.
 * @param {object} vm The VM `installExtensionHost` was called for.
 * @param {object} options The options the GUI passed to `installExtensionHost`.
 * @returns {object|undefined} What to dispose with the extension host.
 */
export const plusWorkspaceHub = (vm, options) => {
    const document: Document | undefined = options?.document ?? globalThis.document;
    if (!document || isIsolatedGitVersionDocument(document) || isTutorialPanelDocument(document)) return undefined;
    const store = (document.defaultView as {ReduxStore?: HubStore} | null)?.ReduxStore;
    if (!store) return undefined;
    const gui = () => store.getState().scratchGui;
    return installWorkspaceHub(vm, {
        document,
        // scripts/site/webpack.config.cts copies the pinned worker to this path.
        workerUrl: new URL(`static/workspace-hub/${WORKSPACE_HUB_VERSION}/hub-worker.js`, document.baseURI),
        readFileHandle: () => gui().tw.fileHandle ?? null,
        readFolderHandle: () => projectFolderDirectory(vm) ?? null,
        readUrlProjectId: () => {
            const id = gui().projectState.projectId;
            return id && id !== '0' ? id : null;
        },
        readTitle: () => gui().projectTitle || undefined,
        // The folder opens after the last change to the store, so it is followed as well.
        subscribe: listener => {
            const stops = [store.subscribe(listener), followProjectFolder(vm, () => listener())];
            return () => {for (const stop of stops) stop();};
        },
        getLocale: () => options?.getLocale?.() ?? options?.locale ?? 'en',
        // Stage 2: tabs on the same project share its edits. The canon is loaded the way the GUI
        // loads a restore point, keeping the file handle and the title; the package owns the rest.
        vmModules: {loadCostume: __TW_PLUS_PROJECT_FOLDER_LOAD_COSTUME__, loadSound: __TW_PLUS_PROJECT_FOLDER_LOAD_SOUND__},
        // It is the project of the open folder too, so the folder stays open and takes over the other tabs' saves.
        replaceProject: (json: string) => keepProjectFolder(vm, async () => {
            const target = vm as HubVm;
            target.quit();
            await target.loadProject(json);
            setTimeout(() => target.renderer?.draw());
        }),
        setProjectChanged: (changed: boolean) => {
            if (!changed) noteSharedProjectSave(vm);
            store.dispatch(changed ? __TW_PLUS_WORKSPACE_HUB_SET_CHANGED__() : __TW_PLUS_PROJECT_FOLDER_SET_UNCHANGED__());
        }
    });
};

/** The variable panel saves its choice with the project's screen state, so it needs an editor that has one. */
export const plusVariablePanel = (vm, options) => {
    const document: Document | undefined = options?.document ?? globalThis.document;
    const screenState = projectScreenState(vm);
    const getLocale = () => options?.getLocale?.() ?? options?.locale ?? 'en';
    return document?.defaultView && screenState ? connectVariablePanel(vm, document, {
        popup: createDesktopPanelHost('variables', 'twPlusVariablesPopout', 360, 480) ?? createWebPanelHost('variables', 360, 480),
        decorate: decorateSurface, screenState, getLocale,
        // A list opens in a tab as a table or a tree. Declaring its type there may add an extension from the catalog.
        mountList: (element, list) => mountVariableTable(element, {vm, getLocale, catalog: plusCatalog, ...list})
    }) : undefined;
};

/** The block palette editor in the drawer, a tab or a separate window, from the Panels menu. */
export const plusPalettePanel = (vm, options) => {
    const document: Document | undefined = options?.document ?? globalThis.document;
    if (!document?.defaultView || !projectScreenState(vm) || isTutorialPanelDocument(document)) return undefined;
    return connectPalettePanel(vm, document, {
        mountPalette: (mount, palette) => mountBlockPalette(mount, {...palette, categoryIcons: paletteCategoryIcons(categoryArtwork)}),
        popup: createDesktopPanelHost('palette', 'twPlusPalettePopout', 620, 760) ?? createWebPanelHost('palette', 620, 760),
        decorate: decorateSurface,
        getLocale: () => options?.getLocale?.() ?? options?.locale ?? 'en'
    });
};

/** The errors and warnings of the project in the drawer, a tab or a separate window, from the Panels menu. */
export const plusProblemsPanel = (vm, options) => {
    const document: Document | undefined = options?.document ?? globalThis.document;
    if (!document?.defaultView || !projectScreenState(vm) || isTutorialPanelDocument(document)) return undefined;
    return connectProblemsPanel(vm, document, {
        popup: createDesktopPanelHost('problems', 'twPlusProblemsPopout', 480, 560) ?? createWebPanelHost('problems', 480, 560),
        decorate: decorateSurface,
        getLocale: () => options?.getLocale?.() ?? options?.locale ?? 'en',
        getMessages: () => (document.defaultView as Window & {ScratchBlocks?: {Msg?: Record<string, string>}}).ScratchBlocks?.Msg ?? {}
    });
};

/** Converting the project into a program for a server, in the drawer, a tab or a separate window, from the Panels menu. */
export const plusServerCompilerPanel = (vm, options) => {
    const document: Document | undefined = options?.document ?? globalThis.document;
    if (!document?.defaultView || !projectScreenState(vm) || isTutorialPanelDocument(document)) return undefined;
    return connectServerCompilerPanel(vm, document, {
        mountCompiler: mountServerCompiler,
        getTitle: () => (document.defaultView as {ReduxStore?: HubStore}).ReduxStore?.getState().scratchGui.projectTitle,
        popup: createDesktopPanelHost('server-compiler', 'twPlusServerCompilerPopout', 480, 720) ??
            createWebPanelHost('server-compiler', 480, 720),
        decorate: decorateSurface,
        getLocale: () => options?.getLocale?.() ?? options?.locale ?? 'en'
    });
};

/** Pair programming in the drawer, a tab or a separate window, from the Panels menu. It needs the local Git panel. */
export const plusPairPanel = (vm, options) => {
    const document: Document | undefined = options?.document ?? globalThis.document;
    if (!localGit || !document?.defaultView || !projectScreenState(vm) || isTutorialPanelDocument(document)) return undefined;
    const panel = connectPairPanel(vm, document, {
        // The guidance opens a folder the way the File menu does: in a new tab on the web when it can.
        openFolder: (target, locale) => {
            if (typeof EditorPreload === 'undefined' && openProjectInNewTab(target, {kind: 'command', command: 'folder'})) return;
            // Only a click in this window lets it show the folder chooser. From the separate window, bring the button here.
            if (typeof EditorPreload !== 'undefined' && !navigator.userActivation.isActive) return panel.show('drawer');
            void projectFolderActions(target as Parameters<typeof projectFolderActions>[0], locale)?.open();
        },
        popup: createDesktopPanelHost('pair', 'twPlusPairPopout', 480, 680) ?? createWebPanelHost('pair', 480, 680),
        decorate: decorateSurface,
        getLocale: () => options?.getLocale?.() ?? options?.locale ?? 'en'
    });
    return panel;
};

/** Chat with collaborators elsewhere, from the Panels menu. The desktop application invites them to the public editor. */
export const plusChatPanel = (vm, options) => {
    const document: Document | undefined = options?.document ?? globalThis.document;
    const relay = typeof __TW_PLUS_CHAT_RELAY__ === 'undefined' ? null : __TW_PLUS_CHAT_RELAY__;
    if (!relay || !document?.defaultView || !projectScreenState(vm) ||
        isTutorialPanelDocument(document)) return undefined;
    return connectChatPanel(vm, document, {
        relay,
        page: typeof EditorPreload === 'undefined' ? undefined : __TW_PLUS_CHAT_INVITATION_PAGE__,
        popup: createDesktopPanelHost('chat', 'twPlusChatPopout', 420, 680) ?? createWebPanelHost('chat', 420, 680),
        decorate: decorateSurface,
        getLocale: () => options?.getLocale?.() ?? options?.locale ?? 'en'
    });
};

/**
 * Making one project together with a friend in the same room, from the Panels menu (#1073). It is there unless the address
 * has `twPlusCoCreation=0`. Call it after the workspace hub is installed for the VM: the rooms are the hub's.
 */
export const plusCoCreationPanel = (vm, options, enabled = coCreation) => {
    const document: Document | undefined = options?.document ?? globalThis.document;
    const view = document?.defaultView;
    if (!enabled || !view || !projectScreenState(vm) || isTutorialPanelDocument(document)) return undefined;
    const getLocale = () => options?.getLocale?.() ?? options?.locale ?? 'en';
    // The friend opens the editor alone, without this page's project. The desktop application sends them to the public editor.
    const editor = new URL(typeof EditorPreload === 'undefined' ? view.location.pathname : __TW_PLUS_CHAT_INVITATION_PAGE__, view.location.href);
    editor.searchParams.set('twPlusCoCreation', '1');
    const address = view.location.href;
    const home = createCoCreationHome({
        vm, document, address, editorAddress: editor.href,
        hub: {coCreationRoom, shareSessionOf},
        // The positioned element around the code area; there is none while another tab covers it.
        container: () => document.querySelector<HTMLElement>('.injectionDiv')?.offsetParent ?? null,
        locale: getLocale,
        notice: text => {showNotice(document, text, {locale: getLocale()});},
        // scripts/site/webpack.config.cts copies the pinned reader to this path.
        decode: createDecoder(new URL('static/co-creation/zxing_reader.wasm', document.baseURI)),
        log: (message, detail) => console.warn(`[co-creation] ${message}`, detail)
    });
    // The request to join counts once: a reload does not ask again.
    if (new URL(address).searchParams.has(CO_CREATION_ARGUMENTS.join)) {
        view.history.replaceState(view.history.state, '', withoutJoin(address));
    }
    const panel = connectCoCreationPanel(vm, document, {mountCoCreation: home.mount, getLocale});
    return {dispose() {
        panel.dispose();
        home.dispose();
    }};
};

/**
 * Build the integration from what it depends on, so a test can hand in its own. The exported
 * `plusIntegration` is this applied to the real package.
 * @param {object} dependencies `mountEditor` and the services below.
 * @returns {object} The integration this distribution supplies.
 */
export const createPlusIntegration = ({
    mountEditor,
    registerBlockShapes = registerDocumentSourceRootHatShape,
    stageControls = getStageControls,
    attachGuide = attachEditorGuide,
    attachScreenRecorder = attachRecorder,
    registerGuide = installGuideExtension,
    actorState = {register: registerActorStateExtension, attach: attachActorStateExtension},
    trustedExtensions = plusTrustedExtensions,
    installExtensionHost = installProjectToolsHost,
    workspaceHub = plusWorkspaceHub,
    variablePanel = plusVariablePanel,
    palettePanel = plusPalettePanel,
    problemsPanel = plusProblemsPanel,
    serverCompilerPanel = plusServerCompilerPanel,
    pairPanel = plusPairPanel,
    chatPanel = plusChatPanel,
    coCreationPanel = plusCoCreationPanel,
    libraryTab = createPlusLibraryTab({
        view: createPlusLibrary((vm, extensionIds) => suggestPaletteReplacements(vm, extensionIds))
    }),
    projectPackager = plusProjectPackager,
    securityReview = plusSecurityReview,
    scriptTransfer = {
        attach: context => attachScriptTransfer({...context, projectTransfer: desktopProjectTransfer(context.document, 'script'),
            sharedClipboard: sharedScriptClipboard(context.document)}),
        stageMenu: stageTransferMenu, finalizeMenu: items => finalizeTransferMenu(items, {addonMessages})
    },
    blockEditor = plusBlockEditor
}) => ({
    // Transfer is always supplied: there is no startup switch, and rollback reverts the integration.
    scriptTransfer,
    /**
     * What this distribution stands behind: an extension its catalog lists loads unsandboxed
     * without a separate review, the way TurboWarp treats its own gallery. The GUI asks; which
     * extensions are trusted that way is a decision about the distribution, so it is made here.
     */
    trustedExtensions,
    /**
     * Install extension loading for one VM: which Loader packages, which cache, how a fetch is
     * retried, what asks the user. The GUI passes in what only it has — its own VM modules, the
     * switch, the archive limits, how a failure is marked and how an authoring controller is made
     * — and disposes of what comes back.
     */
    installExtensionHost: (vm, options) => {
        // About a dozen of this distribution's packages each hold one targetsUpdate and one
        // workspaceUpdate listener and remove it on dispose, which passes EventEmitter's default
        // limit of 10 at startup. Raise it, but keep a finite limit so a real leak still warns.
        vm.setMaxListeners?.(30);
        installHostServices(vm);
        const offer = stageRuntime?.editorExtensions(vm)?.offer;
        const stage = stageRuntime?.registerStage(vm, options?.getLocale ?? (() => options?.locale));
        registerGuide(vm, offer, createStageGuideHost(vm, stage?.layout));
        // Registered before a project loads, so a project that uses the actor-state blocks finds them.
        actorState.register(vm, {offer, getLocale: options?.getLocale ?? (() => options?.locale)});
        const recorder = registerProjectRecorder(vm, offer, options?.getLocale ?? (() => options?.locale));
        const projectChat = recorder && typeof __TW_PLUS_PROJECT_CHAT_RELAY__ !== 'undefined' && __TW_PLUS_PROJECT_CHAT_RELAY__ ?
            installEditorProjectChat(vm.runtime, {
                Chat, document: globalThis.document, destination: __TW_PLUS_PROJECT_CHAT_RELAY__,
                collaborationDestination: __TW_PLUS_CHAT_RELAY__ ?? undefined, recording: recorder.recording,
                events: recorder.events, locale: options?.getLocale?.() ?? options?.locale
            }) : undefined;
        const host = installExtensionHost(vm, options);
        const guiMode = (options?.document ?? globalThis.document)?.defaultView?.ReduxStore?.getState().scratchGui?.mode;
        const disposeQueries = registerQueryExtensions(vm, {
            offer, getLocale: options?.getLocale ?? (() => options?.locale),
            features: {recording: format => recorder?.supported(format)},
            environment: {mode: guiMode?.isPlayerOnly || guiMode?.isEmbedded ? 'player' : 'editor',
                platform: typeof EditorPreload === 'undefined' ? 'web' : 'desktop'}
        });
        const hub = workspaceHub(vm, options);
        const variables = variablePanel(vm, options);
        const palette = palettePanel(vm, options);
        const problems = problemsPanel(vm, options);
        const serverCompiler = serverCompilerPanel(vm, options);
        const pair = pairPanel(vm, options);
        const chat = chatPanel(vm, options);
        const together = hub ? coCreationPanel(vm, options) : undefined;
        // The Panels menu lists the debugger even while its add-on is off, and turns it on for this page and later ones.
        if (variables) {
            offerDebugger(vm, () => {
                __TW_PLUS_ADDON_SETTINGS__.setAddonEnabled('debugger', true);
                __TW_PLUS_ADDON_SETTINGS__.dispatchEvent(new CustomEvent('addon-changed',
                    {detail: {addonId: 'debugger', dynamicEnable: true}}));
            });
        }
        return recorder || hub || variables || palette || problems || serverCompiler || pair || chat || together || disposeQueries ? {...host, dispose () {
            disposeQueries?.();
            projectChat?.();
            recorder?.dispose();
            together?.dispose();
            chat?.dispose();
            pair?.dispose();
            serverCompiler?.dispose();
            problems?.dispose();
            palette?.dispose();
            variables?.dispose();
            hub?.dispose();
            return host.dispose();
        }} : host;
    },
    /**
     * The tab this distribution adds to the extension library: its tag, its icon and what to
     * render when it is selected. The GUI makes room for one tab it does not own and renders what
     * this returns, so the offer, the catalog behind it and the review are all decided here.
     */
    libraryTab,
    /**
     * Where a project that uses this distribution's extensions goes when the editor's Packager
     * button is pressed: this build's own page rather than packager.turbowarp.org, which would
     * produce an HTML without them. The GUI keeps the upstream protocol and asks this first.
     */
    projectPackager,
    /**
     * The review a project's extensions go through before any of them runs: what it asks, what it
     * shows and what needs no asking because this distribution lists it. The GUI keeps its modal,
     * its lock and the extensions it already trusts, and hands all of that in.
     */
    securityReview,
    extensionLoadErrors,
    /**
     * Whether the editor should leave a key event alone because it happened inside this
     * distribution's own UI. The review is the only such UI, and the class it renders comes from
     * the package this repository depends on, so the fork cannot name it.
     * @param {object} event The key event the GUI received.
     * @returns {boolean} True when the editor should not act on it.
     */
    shouldIgnoreKeyEvent: event => projectToolsOwnKeyEvent(event) ||
        securityReview.ownsKeyEvent(event) || webFontOwnsKeyEvent(event),
    /**
     * The form-based block editor: the service that edits one VM's blocks, the editors attached to
     * a workspace, and the dialog. The GUI supplies its translations, its workspace, its modal
     * frame and its palette, because those are its own.
     */
    blockEditor,
    attachWorkspaceMinimap: workspaceMinimap || standardLayout ?
        (workspace, ScratchBlocks) => attachWorkspaceNavigation(workspace, ScratchBlocks, {
            horizontalZoom: standardLayout, minimap: workspaceMinimap, layoutPreference
        }) : undefined,
    translations: {
        en: {...blockEditorTranslations.en, ...extensionLibraryTranslations.en},
        ja: {...blockEditorTranslations.ja, ...extensionLibraryTranslations.ja},
        'ja-hira': extensionLibraryTranslations['ja-hira']
    },
    /**
     * Register the block shapes this distribution's own blocks need, once ScratchBlocks exists.
     *
     * The document editor's root hat is one: the GUI used to register it itself, which meant the
     * GUI had to depend on the package. It calls this instead, right where it registered it.
     * @param {object} ScratchBlocks The loaded ScratchBlocks.
     * @returns {void}
     */
    registerBlockShapes,
    /**
     * The addons whose startup has to settle before anything reads what they patched.
     *
     * `editor-searchable-dropdowns` replaces protected FieldDropdown methods, and the block editor
     * this distribution mounts reads those methods. Without naming it here the block
     * editor could attach to the old methods. Workbench's `gui-addons` watches the runner and does the
     * waiting; this is only the name.
     */
    awaitStartupAddons: ['editor-searchable-dropdowns'],
    /**
     * The stage controls service for one VM. The fork asks for this from both the controls bar and
     * the `Scratch.gui` API, and both must receive the same service: a control registered through
     * the API has to appear in the bar. Keeping the per-VM map here is what guarantees that.
     * @param {object} vm The VM the controls belong to.
     * @returns {object} The service.
     */
    stageControls: vm => stageControls(vm),
    /**
     * Attach the document editor to a workspace. The fork owns when this runs and disposes of
     * what comes back; errors are left to propagate, because the fork logs them and keeping the
     * editor open matters more than this attachment succeeding.
     *
     * There is no startup switch: the editor is always mounted, and a hat gets its file icon only
     * when a registered provider owns its document, so a project without one looks like upstream.
     * Rollback reverts this integration.
     * @param {object} context The VM, document, locale, Blockly, current messages and block operations.
     * @returns {object} Something to dispose.
     */
    attachToWorkspace: ({vm, locale, document: hostDocument, getBlockly, getMessages, projectFolderBlocks = undefined}) => {
        const attached = [];
        // Say "use the Editor's bar" before any extension asks app-shell for a dock. Without this
        // app-shell builds a floating one and a control registered through it would hover over the
        // stage instead of sitting in the bar.
        attached.push(installControlsDock(hostDocument, stageControls(vm)));
        // Before the guide, so that a recording link can hold its tour until the reader starts recording.
        attached.push(attachScreenRecorder({vm, document: hostDocument, locale, controls: stageControls(vm).recordActions}));
        attached.push(attachGuide({vm, document: hostDocument, locale, getBlockly,
            requestTutorialLayout: isCurrent => requestTutorialLayout(layoutPreference, hostDocument, locale,
                enabled => prepareLayoutChange(vm, enabled, locale, hostDocument), isCurrent)}));
        stageRuntime?.stageController(vm)?.attach(locale).catch(error => console.error(error));
        // With Scratch Blocks, a hat it writes into the shown workspace can be undone.
        actorState.attach(vm, {locale, getBlockly}).catch(error => console.error(error));
        attached.push(attachAssetContextMenuIcons(hostDocument, getMessages));
        // Breakpoints marked on blocks; the debugger add-on does the pausing.
        attached.push(attachBreakpointMenu({vm, getBlockly, getLocale: () => locale}));
        // Each sprite and the stage show their own block groups in the palette, saved with the screen state.
        attached.push({dispose: connectPaletteVisibility(vm, () => projectScreenState(vm))});
        // Each sprite keeps its own undo history, and Restore Sprite goes back through recent deletions.
        // While the workspace hub shares the project between tabs, undo goes to the hub instead (#991).
        attached.push(attachTargetUndoHistory({vm, getBlockly, undoProvider: {
            undo: (target, targetId, redo) => workspaceHubUndo(target)?.undo(target, targetId, redo) ?? Promise.resolve(false),
            canUndo: (target, targetId, redo) => workspaceHubUndo(target)?.canUndo(target, targetId, redo) ?? false
        }}));
        // Stage 2 of the workspace hub: capture and replay edits between tabs on the same project.
        if (!isIsolatedGitVersionDocument(hostDocument)) {
            attached.push(attachWorkspaceHub({vm, getBlockly, document: hostDocument, isCodeWorkspace}));
            // The panels this tab opens in their own windows are part of the tab for the hub's edit gate.
            attached.push({dispose: listenPanelWindows(panelWindow => attachWindow(vm, panelWindow))});
        }
        const store = (hostDocument.defaultView as {ReduxStore?: Parameters<typeof attachSpriteRestoreHistory>[0]['store']} | null)?.ReduxStore;
        if (store) attached.push(attachSpriteRestoreHistory({store, vm}));
        // A script dropped on the sprite list says where it was copied, with Undo.
        attached.push(attachSpriteCopyNotice({vm, document: hostDocument, locale}));
        // Renaming to an existing name offers a merge; the palette switches a variable's scope.
        attached.push(attachVariableMerge({vm, getBlockly, document: hostDocument, locale}));
        // Call blocks with one input per argument follow the definitions of Named Functions.
        attached.push(attachNamedCallAlignment({vm, getBlockly}));
        // Each block's menu chooses whether its arguments sit inside it or connect on its right.
        attached.push(attachArgumentLayout({vm, getBlockly, getLocale: () => locale}));
        if (projectFolderBlocks) {
            const attachNavigation = workspaceMinimap || standardLayout ? (workspace, blocks, watermark) =>
                attachReviewNavigation(workspace, blocks, watermark, {
                    horizontalZoom: standardLayout, minimap: workspaceMinimap, layoutPreference
                }) : undefined;
            attached.push(attachProjectFolder(vm, hostDocument, localGit, gitRestoreVersion, locale, getBlockly, projectFolderBlocks,
                attachNavigation));
            if (store) {
                const project = {
                    fetchProject: url => fetchProjectUrl(url),
                    projectState: () => (store as {getState(): {scratchGui: {projectState?: {loadingState: string}}}})
                        .getState().scratchGui.projectState.loadingState,
                    subscribe: listener => store.subscribe(listener)
                };
                // A link with `compare_url` opens the changes from that version to `project_url`.
                attached.push(attachProjectComparisonLink(hostDocument, {
                    ...project, search: hostDocument.defaultView.location.search, locale, zip: JSZip,
                    renderBlock: createScratchBlocksDiffRenderer({getBlockly, ...projectFolderBlocks, showUnregisteredBlocks: true,
                        locale, attachNavigation})
                }));
                // A link with `history_url` shows the history of `project_url` in the Git panel, for reading only.
                if (localGit) attached.push(attachProjectHistoryLink({
                    ...project, page: hostDocument.defaultView.location.href, zip: JSZip, show: root => showRepository(vm, root)
                }));
            }
        }
        const workspace = getDocumentWorkspace(vm);
        const documents = mountEditor({
            vm,
            document: hostDocument,
            language: locale,
            projectTransfer: desktopProjectTransfer(hostDocument, 'yaml'),
            externalEditor: desktopExternalEditor(hostDocument),
            openPanel: request => workspace.open(request),
            getScratch: () => ({vm, gui: {getBlockly}})
        });
        attached.push(documents);
        if (vm.runtime && documents?.getSearchableYamlDocuments && documents.openYamlPreview) {
            attached.push({dispose: connectProjectSearchDocuments(vm.runtime, documents)});
        }
        if (documents?.getPanelRequest && documents.subscribePanelRequests) {
            attached.push({dispose: workspace.connectSource(documents)});
        }
        return {
            dispose () {
                // Each attachment is independent, so one that throws must not keep the others
                // from being released.
                const failures = [];
                for (const attachment of attached.reverse()) {
                    try {
                        attachment?.dispose?.();
                    } catch (error) {
                        failures.push(error);
                    }
                }
                if (failures.length) throw failures[0];
            }
        };
    }
});

// Keys pressed with an IME on reach the stage as `Process`; recover them before the stage reads them.
if (typeof document !== 'undefined') installImeKeyInput(document);

const integration = createPlusIntegration({
    mountEditor: mountDocumentEditor,
    registerBlockShapes (ScratchBlocks) {
        // The fork passes ScratchBlocks itself; the default above only types the part the YAML hat reads.
        installCanvasTextWidth(ScratchBlocks as unknown as TextWidthScratchBlocks);
        installLabelLineBreaks(ScratchBlocks);
        registerDocumentSourceRootHatShape(ScratchBlocks);
        if (paletteDeletePreview) installPaletteDeletePreview(ScratchBlocks);
        if (horizontalBlockPalette || standardLayout || paletteCategoryReorder) {
            installHorizontalBlockPalette(ScratchBlocks, {
                allowManualToggle: horizontalBlockPalette, allowCategoryReorder: paletteCategoryReorder
            });
        }
        installBlockContextMenuIcons(ScratchBlocks);
        installBlockArgumentText(ScratchBlocks);
        installCleanUpComments(ScratchBlocks);
        installBlockNumberInput(ScratchBlocks);
    }
});

/**
 * This distribution's integration, read by the fork through the module it replaced.
 * @returns {object} The integration.
 */
export const plusIntegration = () => integration;
