import {isPlusPermissionDenied} from './tw-plus-extension-host.ts';
import {isExtensionLoadFailure} from './tw-plus-extension-load-failure.ts';
import {cancelProjectTabOpening} from '@kubohiroya/turbowarp-plus-editor-workbench/project-open-tabs';
import {cancelProjectLoad} from '@kubohiroya/turbowarp-plus-editor-workbench/gui-project-load';
import {showProjectLoadFailure} from '@kubohiroya/turbowarp-plus-editor-workbench/project-load-failure';

/** End a load that was refused, or that an extension failed. `closeLoadingScreen` is for a load that opened one. */
export const recoverProjectLoad = (error, closeLoadingScreen = () => {}) => {
    // A cancelled review can also be marked as a loader failure.
    const cancelled = isPlusPermissionDenied(error);
    if (!cancelled && !isExtensionLoadFailure(error)) return false;
    closeLoadingScreen();
    window.ReduxStore.dispatch(cancelProjectLoad());
    showProjectLoadFailure(window.document, {cancelled});
    if (cancelled) cancelProjectTabOpening(window.document);
    return true;
};
