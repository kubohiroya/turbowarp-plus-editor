import {createProjectDialogService} from '@kubohiroya/turbowarp-plus-editor-workbench/project-dialogs';
import snackbarStyles from '@kubohiroya/turbowarp-plus-editor-workbench/project-snackbar.css';
import './dialog.css';
import {extensionLoadErrors} from '../extension-host/load-errors.ts';

export const {createProjectDialogs} = createProjectDialogService({snackbarStyles,
    isCancelled: extensionLoadErrors.isCancelled});
