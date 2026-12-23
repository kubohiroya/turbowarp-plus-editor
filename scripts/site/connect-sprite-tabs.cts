const path = require('node:path');

module.exports = (source: string) => {
    const toolbar = 'onToolbarSlots: hasToolbar ? setToolbarSlots : undefined,';
    const refresh = '    function refreshSurfaces() {\n        if (!multiView)\n            return;';
    const active = `const selection = dockview.onDidActivePanelChange(({ panel }) => {
        documentWorkspace?.notifySave();
        if (syncing)
            return;
        syncing = true;
        try {
            show(panel);
        }
        finally {
            syncing = false;
        }
        scheduleSave();
    });`;
    const fullscreenTabArgs = 'document, multiView ? id => panelDisplay.toggleFullscreen(id) : undefined';
    const fullscreenTab = `createTabComponent: () => new SpriteTab(${fullscreenTabArgs}),`;
    const tabArgs = source.includes(fullscreenTab) ? fullscreenTabArgs : 'document';
    const tab = `createTabComponent: () => new SpriteTab(${tabArgs}),`;
    const targets = 'const originalTargets = () => vm.runtime.targets.filter(target => target.isOriginal);';
    const legacyMountDocument = 'item.session = item.request.mount(element, () => api.close(), documentWorkspace?.notifySave);';
    const protectedMountDocument = `item.session = item.request.mount(element, () => { if (canCloseDocument(componentId))
                            api.close(); }, documentWorkspace?.notifySave);`;
    // Since Workbench 0.79.3 the mount also learns that the tab strip has the layout menu and the close button.
    const tabStripMountDocument = protectedMountDocument.replace('?.notifySave)', '?.notifySave, { tabStrip: Boolean(multiView) })');
    const mountDocument = [tabStripMountDocument, protectedMountDocument].find(slot => source.includes(slot)) ?? legacyMountDocument;
    const dispose = '            flushLayout();';
    const activateOnClick = `body.addEventListener('click', event => {
                    if (active?.id === id)`;
    if ([toolbar, active, refresh, tab, targets, mountDocument, dispose, activateOnClick].some(slot =>
        source.indexOf(slot) < 0 || source.indexOf(slot) !== source.lastIndexOf(slot))) {
        throw new Error('The pinned Editor Layout sprite tab connections have changed');
    }
    const unsaved = require.resolve('@kubohiroya/turbowarp-plus-editor-code-views/dockview-unsaved');
    return `import {mountDockviewUnsaved} from ${JSON.stringify(unsaved)};\n` + source
        .replace(targets, `${targets}\n    const unsaved = multiView && mountDockviewUnsaved(vm, root, locale);`)
        .replace(tab, `createTabComponent: ({id}) => {
            const tab = new SpriteTab(${tabArgs});
            const stop = unsaved && unsaved.tab(tab.element, () => ({
                target: views.get(id)?.target, document: documents.get(id)?.request.reference
            }));
            if (stop) tab.addDisposables({dispose: stop});
            return tab;
        },`)
        .replace(mountDocument, `const stop = unsaved && unsaved.document(element, item.request.reference);
                        try {
                            ${mountDocument.replace('item.session =', 'const session =')}
                            item.session = {...session, get save() { return session.save; },
                                get fileEdit() { return session.fileEdit; }, dispose() {
                                if (stop) stop();
                                session.dispose();
                            }};
                        } catch (error) {
                            if (stop) stop();
                            throw error;
                        }`)
        .replace(dispose, `${dispose}\n            if (unsaved) unsaved.dispose();`)
        .replace(activateOnClick, activateOnClick.replace('active?.id === id',
            'active?.id === id || viewAdapter?.ownsClick?.(event.target)'))
        .replace(toolbar, `${toolbar}
            runTargetSwitch: props.runTargetSwitch,`)
        .replace(refresh, `${refresh}
        // Layout changes can arrive before the editing target has switched.
        const selected = views.get(dockview.activePanel?.id);
        if (options.runTargetSwitch && selected && selected !== active) return;`)
        .replace(active, `const selection = dockview.onDidActivePanelChange(({ panel }) => {
        documentWorkspace?.notifySave();
        if (syncing) return;
        const activate = () => {
            if (!root.isConnected || dockview.activePanel !== panel) return;
            syncing = true;
            try {
                show(panel);
            } finally {
                syncing = false;
            }
            scheduleSave();
        };
        const target = views.get(panel?.id)?.target;
        if (target && options.runTargetSwitch) options.runTargetSwitch(target.id, activate, document);
        else activate();
    });`);
};
