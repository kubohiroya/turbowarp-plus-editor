/**
 * The tours in docs/landing/samples press menu items and checkboxes by name. Guide owns how a tour plays,
 * Workbench names the Panels menu, and the sprite panes name the checkboxes; their own tests cover those.
 * This checks only that the pinned versions agree, so that a renamed panel does not stop the published tours.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {test} from 'node:test';
import {pathToFileURL} from 'node:url';

const packages = 'node_modules/@kubohiroya';
const load = (file: string) => import(pathToFileURL(path.resolve(packages, file)).href);

test('a tour finds the Panels menu and the variable checkboxes by their current names', async () => {
    const {tourLabels} = await import('@kubohiroya/turbowarp-plus-editor-guide');
    const {panelViews} = await load('turbowarp-plus-editor-workbench/dist/panel-icons.js');
    const menu = fs.readFileSync(`${packages}/turbowarp-plus-editor-workbench/dist/panel-host.js`, 'utf8');
    const pane = fs.readFileSync(`${packages}/turbowarp-plus-editor-sprite-panes/src/sprite-asset-pane.tsx`, 'utf8');
    for (const view of ['stage', 'variables'] as const) {
        assert.deepEqual(tourLabels.views[view].slice(0, 2), [panelViews[view].ja, panelViews[view].en], view);
    }
    for (const place of ['tab', 'drawer'] as const) {
        for (const label of tourLabels.places[place]) assert.ok(menu.includes(`'${label}'`), label);
    }
    for (const labels of Object.values(tourLabels.columns)) {
        for (const label of labels.slice(0, 2)) assert.ok(pane.includes(`'${label}'`), label);
    }
    // The pin of the sprite drawer, which the layout tour presses.
    const layout = fs.readFileSync(`${packages}/turbowarp-plus-editor-workbench/dist/standard-layout.js`, 'utf8');
    const targets = fs.readFileSync(`${packages}/turbowarp-plus-editor-guide/src/targets.ts`, 'utf8');
    for (const label of ['スプライト一覧を固定表示', 'Pin sprite list']) {
        assert.ok(layout.includes(`'${label}'`), label);
        assert.ok(targets.includes(`'${label}'`), label);
    }
    // The document tab, which the kamishibai tour opens, rewrites and saves.
    const editor = fs.readFileSync(`${packages}/turbowarp-plus-editor-document-editor/src/client.ts`, 'utf8') +
        fs.readFileSync(`${packages}/turbowarp-plus-editor-document-editor/src/hat-entry.ts`, 'utf8');
    const tour = fs.readFileSync(`${packages}/turbowarp-plus-editor-guide/src/tour.ts`, 'utf8') + targets;
    for (const name of ['data-twpe-yaml-hat-icon', 'twpe-yaml-source-preview', 'twpe-yaml-save']) {
        assert.ok(editor.includes(name), name);
        assert.ok(tour.includes(name), name);
    }
});

test('the history tour finds the Git panel and a version of the project it opens', async () => {
    const {default: JSZip} = await import('@turbowarp/jszip');
    const {createReadOnlyFs, openRepositoryArchive} = await import('@kubohiroya/turbowarp-plus-editor-git');
    const git = await import('isomorphic-git');
    const source = ['history-graph-view.tsx', 'project-change-list.tsx', 'index.tsx']
        .map(name => fs.readFileSync(`${packages}/turbowarp-plus-editor-git/src/${name}`, 'utf8')).join('');
    const guide = ['tour.ts', 'targets.ts'].map(name => fs.readFileSync(`${packages}/turbowarp-plus-editor-guide/src/${name}`, 'utf8')).join('');
    for (const name of ['twgit-history-view', 'twgit-graph-commit', 'twgit-graph-subject', 'twgit-element-list', 'twgit-element-target',
        'data-git-element', 'twgit-element-view']) {
        assert.ok(source.includes(name), name);
        assert.ok(guide.includes(name), name);
    }
    const samples = 'docs/landing/samples';
    const blocks = (json: string) => JSON.parse(json).targets.map((target: {name: string; blocks: object}) => [target.name, target.blocks]);
    for (const language of ['', '.en']) {
        const zip = await JSZip.loadAsync(fs.readFileSync(`${samples}/star-history${language}.zip`));
        const root = await openRepositoryArchive('star-history', zip);
        const log = await git.log({fs: createReadOnlyFs(root), dir: '/', gitdir: '/.git'});
        const subject = /^(?:履歴|history) (.+)$/m.exec(fs.readFileSync(`${samples}/history${language}.txt`, 'utf8'))![1];
        assert.equal(log.filter(entry => entry.commit.message.trim() === subject).length, 1, subject);
        // The history ends at the project that the link opens.
        const project = await JSZip.loadAsync(fs.readFileSync(`${samples}/star-before${language}.sb3`));
        assert.deepEqual(blocks(await zip.file('project.source.json').async('string')), blocks(await project.file('project.json').async('string')));
    }
});
