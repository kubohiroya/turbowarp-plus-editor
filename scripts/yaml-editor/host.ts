import {startDocumentEditorHost} from '@kubohiroya/turbowarp-plus-editor-document-editor/host';
export * from '@kubohiroya/turbowarp-plus-editor-document-editor/host';

// Keep the distribution-specific URL out of the shared bridge implementation.
export function startYamlEditorHost(options: Parameters<typeof startDocumentEditorHost>[0]) {
    return startDocumentEditorHost({publicPath: '/turbowarp-plus-editor/', editorPath: '/turbowarp-plus-editor/editor.html', ...options});
}
