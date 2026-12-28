import JSZip from '@turbowarp/jszip';
import {deserializeBlocks} from 'scratch-vm/src/serialization/sb3.js';
import {historyButton, inspectorCommand} from '../operation-history.ts';
import {extensionLoadErrors} from '../extension-host/load-errors.ts';
import React from 'react';
import {PairProgrammingControls} from './lib/tw-plus-pair-programming.ts';
import '@kubohiroya/turbowarp-plus-editor-pair-programming/styles.css';
import {connect} from 'react-redux';
import {injectIntl} from 'react-intl';
import PaintFontsButton from '@kubohiroya/turbowarp-plus-editor-fonts/paint-fonts-button';
import {createExternalYamlMenuAction} from '@kubohiroya/turbowarp-plus-editor-document-editor';
import {getDocumentWorkspace} from '@kubohiroya/turbowarp-plus-editor-workbench/sprite-tabs';
import {attachDebuggerPanel, type DebuggerInterface} from '@kubohiroya/turbowarp-plus-editor-workbench/debugger-panel';
import '@kubohiroya/turbowarp-plus-editor-workbench/debugger-panel.css';
import {dockviewMultiViewEnabled, externalYamlPort, stageLauncherEnabled, layoutFlags} from '../editor-layout/index.tsx';
import {stageLauncherSlot, stageLauncherSlotClass} from '../editor-layout/context.ts';
import {createSpriteInfoAdapter} from '@kubohiroya/turbowarp-plus-editor-sprite-panes/sprite-properties';
import '@kubohiroya/turbowarp-plus-editor-sprite-panes/sprite-properties.css';
import {createFileMenuItem as createIconFileMenuItem} from '@kubohiroya/turbowarp-plus-editor-workbench/extension-file-menu';
import {canSelectStageSprite, canStartSpriteDrag, projectCatalog, projectCreation, projectFileActions, projectFileOpened, loadedProjectTitle, restoreProjectTitle,
    prepareProjectSb3Save as prepareToolsSave} from '../project-tools/index.ts';
import {withWaitCursor} from '@kubohiroya/turbowarp-plus-editor-workbench/busy-cursor';
import {extendProjectSaver as extendSaver} from '@kubohiroya/turbowarp-plus-editor-workbench/gui-project-save';
import {fetchProjectUrl} from '@kubohiroya/turbowarp-plus-editor-workbench/project-url';
import {withSaveArbitration} from '@kubohiroya/turbowarp-plus-editor-workspace-hub';
export {canSelectStageSprite} from '../project-tools/index.ts';
// The workspace hub asks the other tabs first (turbowarp-plus-editor#991); without a hub it is the tools' own preparation.
export const prepareProjectSb3Save = withSaveArbitration(prepareToolsSave);
import {projectFolderOpenRemote, projectFolderWorkflows} from '../project-folder-host.ts';
import {renderBranchButton} from '@kubohiroya/turbowarp-plus-editor-git';
import '@kubohiroya/turbowarp-plus-editor-git/style.css';
import ProjectFileMenu, {ProjectSaveMenu} from '@kubohiroya/turbowarp-plus-editor-workbench/project-file-menu';
import {openProjectURL} from '@kubohiroya/turbowarp-plus-editor-workbench/project-url';
import {openNewProjectDialog} from '@kubohiroya/turbowarp-plus-editor-workbench/project-file-dialogs';
import '@kubohiroya/turbowarp-plus-editor-windows/styles.css';
import '@kubohiroya/turbowarp-plus-editor-code-views/styles.css';
import '@kubohiroya/turbowarp-plus-editor-fonts/styles.css';
import '@kubohiroya/turbowarp-plus-editor-workbench/edit-menu.css';
import '@kubohiroya/turbowarp-plus-editor-workbench/info-menu.css';
import '@kubohiroya/turbowarp-plus-editor-workbench/project-file-menu.css';
import '@kubohiroya/turbowarp-plus-editor-workbench/project-load-progress.css';
import '@kubohiroya/turbowarp-plus-editor-workbench/project-search.css';
import '@kubohiroya/turbowarp-plus-editor-workbench/stage-controls.css';
import {collectBeforeSaving, projectSaveShortcut} from '@kubohiroya/turbowarp-plus-editor-workbench/project-file-dialogs';
import {GitFileMenu} from '@kubohiroya/turbowarp-plus-editor-git';
import {projectFolderActions} from '@kubohiroya/turbowarp-plus-editor-project-folder';
import {attachRestartIndicator} from '@kubohiroya/turbowarp-plus-editor-workbench/restart-indicator';
import StageControlsView from '@kubohiroya/turbowarp-plus-editor-workbench/stage-controls-view';
import {attachBackpackDrop, receiveBackpackDrop} from '../editor-backpack/index.tsx';
import {connectTestRun} from '../test-run/editor.ts';
import {attachDesktopCode, desktopCodeEnabled} from '../editor-views/desktop-code.ts';
import {hostIntegration, hostProjectPackager, hostStageControls} from './lib/tw-plus-integration-points.ts';
import {SpritePropertiesPanel} from './lib/tw-sprite-properties-panel.tsx';
import {attachHostScriptTransfer as attachScriptTransfer, hostStageTransferMenu as createStageMenu} from './lib/tw-plus-transfer.ts';
import {readWebStartupFeatureFlags} from '../startup-feature-flags.ts';
import {attachDockedCodeExtensions, attachStageCodePrewarm} from '@kubohiroya/turbowarp-plus-editor-code-views';
import {attachCodeWorkspace} from '@kubohiroya/turbowarp-plus-editor-code-views/sprite-code-windows';
import {attachDockedScriptLayout, getDockedScriptLayout, setDockedRelationVisibility} from '@kubohiroya/turbowarp-plus-editor-code-views/script-layout';
import {ProjectSearch} from '@kubohiroya/turbowarp-plus-editor-workbench/project-search';
import {attachEditMenuWorkspace, renderEditMenu as renderEditCommands,
    renderEditMenuRestore as renderRestoreLabel} from '@kubohiroya/turbowarp-plus-editor-workbench/edit-menu';
import {renderCodeMenu as renderCodeCommands} from '@kubohiroya/turbowarp-plus-editor-workbench/code-menu';
import {renderPanelMenu} from '@kubohiroya/turbowarp-plus-editor-workbench/panel-menu';
import {createWebPanelHost} from '../editor-layout/desktop-panel-host.ts';
import {decorateSurface} from '../editor-backpack/surface-styles.ts';
import {renderMenuIcon} from '../context-menu-icons/index.ts';
import {flushPendingSurfaceEdits} from '@kubohiroya/turbowarp-plus-editor-windows/surfaces';
import {bindProjectOpenTabActions, openProjectInNewTab} from '@kubohiroya/turbowarp-plus-editor-workbench/project-open-tabs';
import {isObservedProjectVersion, registerPlaytestDebugger, type PlaytestDebugger}
    from '@kubohiroya/turbowarp-plus-editor-git/project-version-preview';

export * from './lib/tw-plus-integration-points.ts';
// Desktop and the GUI call this before saving, leaving the normal layout or quitting.
export {flushPendingSurfaceEdits};
// The Workbench's menu bar reads the GUI's state with it.
export {connect};
import {extendAssetTab as extendTabSelection, extendBlocks as extendCodeArea, extendExtensionLibrary as addLibraryTab, extendFileUploader as extendUploader, extendSoundEditor as addSoundEdits, extendStage as extendStageContainer} from '@kubohiroya/turbowarp-plus-editor-workbench/gui-containers';
export {extendAssetPanel, extendAssetSelector, extendGUI, extendLibrary, extendMenuBar, extendSpriteList, extendSpriteSelector, extendSpriteSelectorItem, extendStageHeader, extendStageSelector, extendStageWrapper,
    extendTargetPane, extendTargetPaneComponent} from '@kubohiroya/turbowarp-plus-editor-workbench/gui-containers';
import {extendAssetTabPanel} from '@kubohiroya/turbowarp-plus-editor-workbench/gui-asset-panel';
import {extendModal} from '@kubohiroya/turbowarp-plus-editor-workbench/gui-modal';
import {extendMonitor as addMonitorDrag, extendStageSize} from '@kubohiroya/turbowarp-plus-editor-workbench/gui-stage';
export {extendControls} from '@kubohiroya/turbowarp-plus-editor-workbench/gui-stage';
export const extendAssetTab = (AssetTab, kind) => extendTabSelection(extendAssetTabPanel(AssetTab, kind, BackdropListActions), kind);
export const extendMonitor = Monitor => attachStageMonitorDrag && addMonitorDrag(Monitor, attachStageMonitorDrag);
export const extendStage = Stage => extendStageContainer(extendStageSize(Stage), {canSelectSprite: canSelectStageSprite, canStartDrag: canStartSpriteDrag});
export const extendExtensionLibrary = ExtensionLibrary => addLibraryTab(ExtensionLibrary, (hostIntegration() as {libraryTab?: any} | null)?.libraryTab);
export {extendFontsModal} from '@kubohiroya/turbowarp-plus-editor-fonts/gui-fonts-modal';
export const renderEditMenu = props => renderEditCommands({...props, renderIcon: renderMenuIcon});
// The Code menu runs its commands in the code area beside the menu bar. The Panels menu follows it.
export const renderCodeMenu = props => React.createElement(React.Fragment, null,
    renderCodeCommands({...props,
        getCode: () => getDockedScriptLayout(props.vm), renderIcon: renderMenuIcon}),
    renderPanelMenu({...props, inspectData: inspectorCommand(),
        stageControls: hostStageControls(props.vm, hostIntegration())}));
export const renderEditMenuRestore = label => renderRestoreLabel(label, renderMenuIcon);
export {ProjectInfoMenu} from '../project-tools/info-menu.tsx';
const getProjectSearchMessages = () => window.ScratchBlocks?.Msg ?? {};
export const renderProjectSearch = ({vm, locale}) => React.createElement(ProjectSearch, {
    project: vm.runtime, locale, getMessages: getProjectSearchMessages
});
export const hostStageTransferMenu = context => createStageMenu({...context, document, Zip: JSZip, deserializeBlocks},
    hostIntegration(), dockviewMultiViewEnabled);
export * from './lib/tw-plus-extension-host.ts';
import {installSecurityHost} from './lib/tw-plus-extension-host.ts';
import {getPlusReviewedMode} from './lib/tw-plus-extension-permissions.ts';
import {extendSecurityManager as extendManager} from '@kubohiroya/turbowarp-extension-security-dialog/gui-security-manager';
declare const __TW_PLUS_PROJECT_FOLDER_SET_TITLE__: (title: string) => unknown;
declare const __TW_PLUS_REVISION_PROJECT_STATE__: {getIsAnyCreatingNewState(state: string): boolean};
const guiState = () => window.ReduxStore.getState().scratchGui;
export const extendSecurityManager = (SecurityManager, parts) => connect(state => ({locale: state.locales.locale}))(
    extendManager(SecurityManager, {...parts, Modal: connect(({locales}) => ({isRtl: locales.isRtl}))(extendModal(parts.Modal.WrappedComponent))}, {installSecurityHost, getReviewedMode: getPlusReviewedMode, projectState: {
        getTitle: () => guiState().projectTitle,
        setTitle: title => window.ReduxStore.dispatch(__TW_PLUS_PROJECT_FOLDER_SET_TITLE__(title)),
        isNew: () => __TW_PLUS_REVISION_PROJECT_STATE__.getIsAnyCreatingNewState(guiState().projectState.loadingState)
    }, onDisposeError: error => console.error('Could not dispose the extension host', error)}));
export * from './lib/tw-plus-extension-permissions.ts';
export * from './lib/tw-plus-extension-load-failure.ts';
import {createAddonStartup} from '@kubohiroya/turbowarp-plus-editor-workbench/gui-addons';
import {recoverProjectLoad} from './lib/tw-extension-security-cancel.ts';
import {extendVMManager as extendProjectLoad} from '@kubohiroya/turbowarp-plus-editor-workbench/gui-project-load';
export {reduceProjectState} from '@kubohiroya/turbowarp-plus-editor-workbench/gui-project-load';
export const extendVMManager = VMManager => extendProjectLoad(VMManager, {loaded: restoreProjectTitle, recoverLoad: recoverProjectLoad});
import getBlockEditorService from './lib/tw-block-editor-service.ts';
import createPreviewVm from './lib/tw-preview-vm.ts';
// A service that this build does not have stays undefined, so that an extension can tell.
export const extendGuiAPI = Scratch => {
    Scratch.gui.createPreviewVm = () => createPreviewVm(Scratch.vm.constructor);
    const stage = hostStageControls(Scratch.vm, hostIntegration());
    if (stage) Scratch.gui.stageControls = stage.api;
    const blockEditor = getBlockEditorService(Scratch.vm, undefined);
    if (blockEditor) Scratch.gui.blockEditors = blockEditor.api;
};
import createBlocksWrapper from './containers/tw-plus-blocks.tsx';
const addonStartup = createAddonStartup((hostIntegration() as {awaitStartupAddons?: string[]}).awaitStartupAddons ?? [],
    error => console.error(error));
export const {watchAddons, watchAddonStartup} = addonStartup;
export const extendBlocks = (Blocks, {ModalComponent, onError}) =>
    createBlocksWrapper({ModalComponent, onError})(extendCodeArea(Blocks, {
        attachCodeWorkspace: attachSpriteCodeWorkspace, attachScriptTools, onError,
        startupReady: addonStartup.ready
    }));
export {createWorkspaceAttachment} from './containers/tw-plus-workspace-attachment.tsx';

export {renderAccountControls} from './lib/tw-plus-pair-programming.ts';
// The pair button's guidance opens a folder the way the File menu does: in a new tab on the web when it can.
const openProjectFolder = (vm: object, locale: string) => {
    if (typeof EditorPreload === 'undefined' && openProjectInNewTab(vm, {kind: 'command', command: 'folder'})) return;
    void projectFolderActions(vm as Parameters<typeof projectFolderActions>[0], locale)?.open();
};
const ExtensionControls = connect(({scratchGui: {mode}}) => ({
    stageOnly: mode.isPlayerOnly || mode.isFullScreen
}))(({vm, isSmall, menuLocale, stageOnly}) => {
    const mountStageLauncher = React.useCallback((element: HTMLDivElement | null) => {
        if (element) element.appendChild(stageLauncherSlot(vm));
    }, [vm]);
    if (stageOnly !== (menuLocale === undefined)) return null;
    const service = hostStageControls(vm, hostIntegration());
    // The pair button sits with the stage controls when they exist, and on its own otherwise.
    const pair = menuLocale !== undefined &&
        React.createElement(PairProgrammingControls, {vm, locale: menuLocale, openFolder: openProjectFolder});
    return React.createElement(React.Fragment, null,
        menuLocale !== undefined && historyButton(React.createElement, menuLocale),
        // The current branch, left of the stage launcher; it renders nothing while no Git panel is mounted (#478).
        menuLocale !== undefined && renderBranchButton(React.createElement, {vm, locale: menuLocale}),
        menuLocale !== undefined && stageLauncherEnabled &&
            React.createElement('div', {className: stageLauncherSlotClass, ref: mountStageLauncher}),
        service ? React.createElement(StageControlsView, {service, isSmall, menuLocale}, pair) : pair);
});
// The menu bar calls this too, with its locale; only the GUI's own controls hold the green flag.
const RestartIndicator = connect(({locales}) => ({locale: locales.locale}))(({vm, locale}) => {
    const anchor = React.useRef<HTMLSpanElement>(null);
    React.useEffect(() => {
        const button = anchor.current?.parentElement?.querySelector<HTMLImageElement>('[class*="green-flag_green-flag_"]');
        return button && attachRestartIndicator(button, {runtime: vm.runtime, locale});
    }, [vm, locale]);
    return React.createElement('span', {hidden: true, ref: anchor});
});
export const renderStageControls = props => React.createElement(React.Fragment, null,
    React.createElement(ExtensionControls, props),
    props.menuLocale === undefined && React.createElement(RestartIndicator, {vm: props.vm}));

export const setDebuggerMenuButton = (vm: object, element: HTMLElement | null) => {
    if (isObservedProjectVersion(window)) return false;
    const service = hostStageControls(vm, hostIntegration());
    if (!service) return false;
    // Not shown: the Panels menu opens the debugger and reads the add-on's unread mark from this button.
    service.setDebuggerButton(element);
    return true;
};

export const setRecordMenuButton = (vm: object, element: HTMLElement | null, idleText?: string) => {
    const service = hostStageControls(vm, hostIntegration());
    if (!service) return false;
    service.setRecordButton(element, idleText);
    return true;
};

// The add-on builds one debugger per VM, so it is attached once and lives as long as the page.
export const setDebuggerInterface = (vm: object, debuggerInterface: DebuggerInterface & {observe?: PlaytestDebugger}) => {
    if (isObservedProjectVersion(window) && debuggerInterface.observe) {
        registerPlaytestDebugger(vm, debuggerInterface.observe);
        return false;
    }
    attachDebuggerPanel(debuggerInterface, {document, vm, popup: createWebPanelHost('debugger', 640, 480),
        decorate: decorateSurface});
    return true;
};

// The GUI's own elements around the workspace, which the code views receive instead of looking up GUI class names.
const presentationElements = (injection: HTMLElement) => {
    const wrapper = injection.closest('[class*="gui_blocks-wrapper_"]');
    return {
        wrapper,
        extensionButton: wrapper?.parentElement.querySelector<HTMLElement>(':scope > [class*="gui_extension-button-container_"]'),
        watermark: wrapper?.parentElement.querySelector<HTMLElement>(':scope > [class*="gui_watermark_"]')
    };
};

const attachScriptTools = context => {
    if (!startup.standardLayout) setDockedRelationVisibility(context.vm, {function: false, message: false});
    const transfer = attachScriptTransfer(context, hostIntegration(), attachBackpackDrop);
    const code = attachDesktopCode({...context, receiveBackpackDrop});
    const extensions = attachDockedCodeExtensions(context);
    const prewarm = startup.stageCodePrewarm ? attachStageCodePrewarm(context) : undefined;
    const editMenu = attachEditMenuWorkspace(context);
    const scriptLayout = attachDockedScriptLayout({...context, presentationElements});
    scriptLayout.view.relations?.setEnabled(startup.standardLayout);
    const testRun = connectTestRun(context.vm);
    return {dispose() {
        testRun.dispose();
        scriptLayout.dispose();
        editMenu.dispose();
        prewarm?.dispose();
        extensions.dispose();
        code?.dispose();
        transfer?.dispose();
    }};
};

export {EditorLayout} from '../editor-layout/index.tsx';

const startupSearch = typeof window === 'undefined' ? '' : window.location.search;
const startup = readWebStartupFeatureFlags(startupSearch);
const attachSpriteCodeWorkspace = (startup.spriteCodeWindows || layoutFlags.standardLayout) && !desktopCodeEnabled ?
    context => attachCodeWorkspace({...context, presentationElements}) : undefined;
export {useSpriteCodeWindows} from '@kubohiroya/turbowarp-plus-editor-code-views/sprite-code-windows';
export const wrapSpriteInfo = (startup.spriteProperties || layoutFlags.standardLayout) ?
    SpriteInfo => connect(({locales, scratchGui: {targets, vm}}) => ({
        targetId: targets.editingTarget, values: targets.sprites[targets.editingTarget], vm, locale: locales.locale
    }))(createSpriteInfoAdapter(SpriteInfo, SpritePropertiesPanel)) : undefined;
export {spriteListClasses} from '@kubohiroya/turbowarp-plus-editor-sprite-panes/sprite-properties';

import {attachStageMonitorDrag} from '../editor-layout/stage-panel.tsx';
export {StagePanel} from '../editor-layout/stage-panel.tsx';
export {StageDisplayMenu} from '../editor-layout/stage-display-menu.tsx';
import {BackdropListActions} from '../editor-layout/target-list.tsx';
export {TargetListLayout, TargetListPanel, SpriteGrid, BackdropTile} from '../editor-layout/target-list.tsx';

export const extensionInFileMenu = startup.extensionFileMenu;
export const createFileMenuItem = extensionInFileMenu ? createIconFileMenuItem : undefined;
const externalYamlActions = new WeakMap<object, {locale: string; action: ReturnType<typeof createExternalYamlMenuAction>}>();
const externalYamlMenuAction = (vm, locale) => {
    if (!externalYamlPort || !vm) return undefined;
    let entry = externalYamlActions.get(vm);
    if (!entry || entry.locale !== locale) {
        const action = createExternalYamlMenuAction({vm, locale, port: externalYamlPort,
            openPanel: request => getDocumentWorkspace(vm).open({...request, transient: true}), document});
        entry = {locale, action};
        externalYamlActions.set(vm, entry);
    }
    return entry.action;
};

import {captureRecordingTarget, createAssetEditSession, moveSoundHistory} from '@kubohiroya/turbowarp-plus-editor-code-views/asset-edit-session';
import {extendPaintEditor as addCostumeEdits, extendRecordModal as addRecordingTarget} from '@kubohiroya/turbowarp-plus-editor-workbench/gui-asset-edits';
export const extendSoundEditor = SoundEditor => addSoundEdits(SoundEditor,
    {createSession: () => createAssetEditSession('sound'), moveHistory: moveSoundHistory});
const PaintFonts = injectIntl(PaintFontsButton);
export const extendPaintEditor = PaintEditor => addCostumeEdits(PaintEditor, {createSession: () => createAssetEditSession('costume'),
    renderToolbar: ({onManageFonts}) => React.createElement(PaintFonts, {onOpen: onManageFonts})});
export const extendRecordModal = RecordModal => addRecordingTarget(RecordModal, {captureTarget: captureRecordingTarget});
import {extendPackagerIntegration as extendPackager} from '@kubohiroya/turbowarp-plus-editor-workbench/gui-packager';
import {serializeProjectForExport} from '../packager/handoff.ts';
export const extendPackagerIntegration = (PackagerIntegration, packagerURL) => extendPackager(PackagerIntegration, packagerURL,
    {connectPackager: hostProjectPackager, serialize: serializeProjectForExport});
export {extendLoader} from '@kubohiroya/turbowarp-plus-editor-workbench/gui-loader';
// The stage's fullscreen keeps the editor's URL. Direct fullscreen links still work.
export const keepEditorPathInFullscreen = true;
// The web editor reads a project URL through the Workbench; Desktop keeps the GUI's own fetch.
export const loadProjectUrl = typeof EditorPreload === 'undefined' ?
    load => withWaitCursor([document], () => load(fetchProjectUrl)) : undefined;
export const extendProjectSaver = (ProjectSaver, downloadBlob) => extendSaver(ProjectSaver, downloadBlob,
    {prepare: prepareProjectSb3Save, saveFromMenu: saveProjectFromFileMenu});

const projectFileTypes = [
    {description: 'Scratch 3 Project', accept: {'*/*': ['.sb3']}},
    {description: 'Scratch 1 and 2 Projects', accept: {'*/*': ['.sb', '.sb2']}}
];
export const extendFileUploader = (Uploader, {closeLoadingProject}) => extendUploader(Uploader, {fileTypes: projectFileTypes,
    openInNewTab: openProjectInNewTab, loadedTitle: loadedProjectTitle, fileOpened: projectFileOpened,
    recoverLoad: error => recoverProjectLoad(error, () => window.ReduxStore.dispatch(closeLoadingProject()))});

// Overwriting and saving into the project folder collect other windows' edits first, as Save As does.
const collectingSaves = (storage, folder) => collectBeforeSaving(storage, folder, () => flushPendingSurfaceEdits());

export const renderProjectSaveMenu = startup.standardLayout ? ({vm, locale = 'en', storage: gui}) => {
    const {storage, folder} = collectingSaves(gui, projectFolderActions(vm, locale));
    const {saveAs, saveNew, saveCommit} = projectFileActions(vm, locale, storage, () => folder?.detach(), undefined, projectFolderWorkflows(vm));
    return React.createElement(ProjectSaveMenu, {locale, entries: {storage, folder, saveAs, saveNew, saveCommit}});
} : undefined;

const openProjectURLFromMenu = (vm, locale, storage) => openProjectURL(document, locale, {
    vm, storage, loadedTitle: () => loadedProjectTitle(vm),
    isDirty: () => Boolean(window.ReduxStore?.getState().scratchGui.projectChanged),
    detachFolder: () => projectFolderActions(vm, locale)?.detach(),
    isCancelled: error => extensionLoadErrors.isCancelled(error)
});

export const bindProjectOpenTabStorage = ({vm, locale = 'en', storage, create, defaultTitle}) => {
    const createNew = () => {
        const {createIn, newProject} = projectCreation(vm, locale, create, projectFolderWorkflows(vm), defaultTitle);
        return openNewProjectDialog(document, locale, {...newProject, create, createIn});
    };
    bindProjectOpenTabActions(vm, {storage, fileOpened: file => projectFileOpened(vm, file), commands: {
        url: () => openProjectURLFromMenu(vm, locale, storage),
        folder: () => projectFolderActions(vm, locale)?.open(),
        'browser-folder': () => projectFolderActions(vm, locale)?.openBrowser?.(),
        remote: () => projectFolderOpenRemote(vm)?.(locale),
        catalog: () => projectCatalog(vm, locale, storage, createNew)
    }});
    return null;
};

export const renderProjectFileWorkflow = startup.standardLayout ? ({
    vm, locale = 'en', MenuItem, MenuSection, close, storage: gui, create, newWindow, open, restore, exportProject, addExtension, defaultTitle
}) => {
    const {storage, folder} = collectingSaves(gui, projectFolderActions(vm, locale));
    const workflows = projectFolderWorkflows(vm);
    const actions = projectFileActions(vm, locale, storage, () => folder?.detach(), addExtension, workflows);
    const {createIn, newProject} = projectCreation(vm, locale, create, workflows, defaultTitle);
    const inline = {vm, locale, MenuItem, MenuSection: React.Fragment, onRequestClose: close};
    const openExport = exportProject && (actions.exportProject ? () => actions.exportProject(exportProject) : exportProject);
    const openRemote = projectFolderOpenRemote(vm);
    bindProjectOpenTabActions(vm, {storage: gui, fileOpened: file => projectFileOpened(vm, file), commands: {
        url: () => openProjectURLFromMenu(vm, locale, gui),
        folder: folder?.open, 'browser-folder': folder?.openBrowser,
        remote: openRemote && (() => openRemote(locale)),
        catalog: () => projectCatalog(vm, locale, gui, () =>
            openNewProjectDialog(document, locale, {...newProject, create, createIn}))
    }});
    return React.createElement(ProjectFileMenu, {locale, MenuItem, MenuSection, close, entries: {
        ...actions, create, createIn, newProject, newWindow, open, storage,
        openURL: () => openProjectInNewTab(vm, {kind: 'command', command: 'url'}) || openProjectURLFromMenu(vm, locale, gui),
        folder: folder && {...folder,
            open: () => (typeof EditorPreload === 'undefined' &&
                openProjectInNewTab(vm, {kind: 'command', command: 'folder'})) || folder.open(),
            openBrowser: folder.openBrowser && (() => openProjectInNewTab(vm, {kind: 'command', command: 'browser-folder'}) || folder.openBrowser())},
        restore,
        catalog: createProject => openProjectInNewTab(vm, {kind: 'command', command: 'catalog'}) ||
            projectCatalog(vm, locale, gui, createProject),
        exportProject: openExport,
        openRemote: openRemote && (() => openProjectInNewTab(vm, {kind: 'command', command: 'remote'}) || openRemote(locale)),
        git: layoutFlags.localGit && workflows &&
            React.createElement(GitFileMenu, {...inline, exportProject: openExport}),
        externalYamlAction: externalYamlMenuAction(vm, locale)
    }, workspace: getDocumentWorkspace(vm)});
} : undefined;

export const saveProjectFromFileMenu = (vm, gui, promptForTarget) => {
    const workspace = getDocumentWorkspace(vm);
    if (!promptForTarget && workspace.saveScope === 'tab') {
        void workspace.saveActive();
        return;
    }
    const locale = document.documentElement.lang || 'en';
    const {storage, folder} = collectingSaves(gui, projectFolderActions(vm, locale));
    // A project with no save target yet asks where to save it, and that place becomes its target (#679).
    projectSaveShortcut(storage, folder, promptForTarget ?
        () => projectFileActions(vm, locale, storage, () => folder?.detach(), undefined, projectFolderWorkflows(vm)).saveNew?.() : undefined);
};
