import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {test} from 'node:test';
import {brandEditor, guardedPages, stalePageGuard} from '../scripts/site/brand-editor.ts';

test('each page that people open watches for the scripts of an older build before it loads them', async t => {
    const output = await fs.mkdtemp(path.join(os.tmpdir(), 'stale-page-'));
    t.after(() => fs.rm(output, {recursive: true}));
    const prefix = '/turbowarp-plus-editor/';
    for (const page of guardedPages) {
        await fs.writeFile(path.join(output, page), `<!doctype html><html><head><title>T</title></head><body><script src="${prefix}js/a.js"></script></body></html>`);
    }
    await brandEditor(output, prefix);
    for (const page of guardedPages) {
        const html = await fs.readFile(path.join(output, page), 'utf8');
        const at = html.indexOf(stalePageGuard(page, prefix));
        assert.ok(at > 0 && at < html.indexOf('js/a.js'), page);
        assert.equal(html.split('</script>').length, 3, `${page} has only the guard and its own script`);
    }
});
