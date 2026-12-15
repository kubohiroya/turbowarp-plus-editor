import {createBrowserHost, createSurfaceRecovery} from '@kubohiroya/turbowarp-plus-editor-windows/surfaces';

const storage = () => {
    try {
        return typeof window === 'undefined' ? null : window.localStorage;
    } catch {
        return null;
    }
};
// Shared by the panel and backpack windows that live outside Dockview.
export const surfaceRecovery = createSurfaceRecovery(storage());

export function createDesktopPanelHost(kind, flag, width, height, synchronousPageHide = true) {
    if (typeof EditorPreload === 'undefined' || new URLSearchParams(location.search).get(flag) !== '1') return null;
    return createBrowserHost(window, (_url, ticket) => window.open(
        'about:blank', `tw-plus-${kind}-${ticket}`, `popup,width=${width},height=${height}`
    ), `${kind}-popout.html`, true, synchronousPageHide);
}

// Each web panel window, while it is open, belongs to this tab: the workspace hub's edit gate counts its
// focus and input as the tab's (turbowarp-plus-editor#991). The hub hands the listener in.
let panelWindowListener: ((panelWindow: Window) => () => void) | null = null;
export const listenPanelWindows = (listener: (panelWindow: Window) => () => void) => {
    panelWindowListener = listener;
    return () => {
        if (panelWindowListener === listener) panelWindowListener = null;
    };
};
const announcePanelWindows = host => ({
    open(request) {
        const connection = host.open(request);
        connection?.ready.then(({mount}) => {
            const panelWindow = mount.ownerDocument.defaultView;
            if (!panelWindow || !panelWindowListener || connection.disconnected.aborted) return;
            const detach = panelWindowListener(panelWindow);
            connection.disconnected.addEventListener('abort', () => detach(), {once: true});
        }, () => undefined);
        return connection;
    }
});

export function createWebPanelHost(kind, width, height) {
    if (typeof EditorPreload !== 'undefined' || typeof window === 'undefined') return null;
    return announcePanelWindows(createBrowserHost(window, (url, ticket) => window.open(
        url.href, `tw-plus-${kind}-${ticket}`, `popup,width=${width},height=${height}`
    ), 'stage-popout.html', true, true));
}
