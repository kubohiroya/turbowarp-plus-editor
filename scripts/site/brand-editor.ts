import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {editorSocialCard} from './social-card.ts';
import {EDITOR_TAB_NAME} from '@kubohiroya/turbowarp-plus-editor-workbench/browser-tab-title';
import {stalePageScript} from '@kubohiroya/turbowarp-plus-editor-workbench/stale-page';

/** The pages that people open by their address, so a browser can keep one after its scripts are gone. */
export const guardedPages = ['editor.html', 'player.html', 'embed.html', 'fullscreen.html'];
export const stalePageGuard = (page: string, prefix: string) =>
    `<script>${stalePageScript({scripts: `${prefix}js/`, editable: page === 'editor.html'})}</script>`;

export async function brandEditor(output, prefix = '/turbowarp-plus-editor/') {
    const editor = path.join(output, 'editor.html');
    let html = await fs.readFile(editor, 'utf8');
    html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${EDITOR_TAB_NAME}</title>`);
    html = html.replace(/<link\b[^>]*\brel=["'](?:shortcut\s+)?icon["'][^>]*>/gi, '');
    html = html.replace('</head>', `<link rel="icon" href="${prefix}assets/icon.svg" type="image/svg+xml">\n  ${editorSocialCard()}</head>`);
    await fs.writeFile(editor, html);
    for (const page of guardedPages) {
        const file = path.join(output, page);
        const source = await fs.readFile(file, 'utf8');
        // The scripts are in the body, so the guard at the end of the head runs before them. It has Japanese text,
        // which must not push the character set out of the first bytes of the page.
        const guarded = source.replace('</head>', () => stalePageGuard(page, prefix) + '</head>');
        assert.notEqual(guarded, source, `No head to guard: ${page}`);
        await fs.writeFile(file, guarded);
    }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await brandEditor(process.argv[2]);
