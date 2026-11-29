const fs = require('node:fs/promises');
const {createHash} = require('node:crypto');
const JSZip = require('@turbowarp/jszip');
const {project: buildProject} = require('../extension-loader/project.cts');
const selectBackdrop = require('../../fixtures/select-backdrop.ts').default;
const {selectNativeProject} = require('./native-picker.cts');
const {test, expect, editorDialog} = require('./fixtures.cts');

const savedValue = {duration: 9, label: '最新版「秋」 & "scene"'};
const iconSelector = '[data-block-editor-icon]';
const modal = editorDialog;
const label = page => modal(page).getByRole('textbox', {name: 'Scene label*', exact: true});
const duration = page => modal(page).getByRole('spinbutton', {name: 'Duration (seconds)*', exact: true});
const save = page => modal(page).locator('[data-block-editor-save]');
const cancel = page => modal(page).getByRole('button', {name: 'キャンセル', exact: true});

const start = async (page, query = '') => {
    await page.goto('editor.html?lang=ja' + query);
    await expect(page.locator('.blocklyToolboxDiv')).toBeVisible();
};

const expectSampleLoaded = async page => {
    await expect.poll(() => page.evaluate(() => {
        try { return JSON.parse(vm.toJSON()).turboWarpPlus?.extensions?.find(spec => spec.id === 'blockeditordemo')?.execution; }
        catch { return null; }
    })).toBe('unsandboxed');
};

// A browser whose catalog does not list the sample asks before running it, on the one review a
// project's extensions go through when it opens, and the Loader acts on that answer.
const approveSample = async (page, source) => {
    const review = page.getByRole('dialog').filter({has: page.locator('.twextsec-review')});
    await expect(review).toBeVisible();
    const row = review.locator('.twextsec-row[data-key="blockeditordemo"]');
    // The review reads the name from the embedded sample before the Loader runs it.
    await expect(row.locator('.twextsec-head strong')).toHaveText('Block editor demo');
    await expect(row.locator('.twextsec-id')).toHaveText('blockeditordemo');
    await expect(row.locator('.twextsec-digest')).toContainText(createHash('sha256').update(source).digest('hex'));
    await review.getByTestId('twextsec-enable-all').click();
    await expect(review).toHaveCount(0);
    // No second, per-extension prompt follows the review.
    await expect(page.getByTestId('tw-plus-permission')).toHaveCount(0);
    await expectSampleLoaded(page);
};

const openProjectURL = (page, baseURL, bytes, flags = {}) => {
    const url = new URL('editor.html', baseURL);
    url.search = new URLSearchParams({
        lang: 'ja',
        ...flags,
        project_url: `data:application/octet-stream;base64,${bytes.toString('base64')}`
    }).toString();
    return page.goto(url.href);
};

// Start with an actual SB3 containing the published editor example, not a palette drag.
// The catalog route has its own E2E suite; this one tests extension-backed block data and
// the Editor's standard save/reopen routes.
const loadSample = async (page, baseURL, flags = {}) => {
    const response = await page.request.get(new URL('static/extensions/block-editor.js', baseURL).href);
    expect(response.ok()).toBeTruthy();
    const code = await response.body();
    const source = code.toString('utf8');
    const bytes = await buildProject({
        id: 'blockeditordemo', code, sha256: createHash('sha256').update(code).digest('hex'),
        embeddedPath: 'extensions/block-editor.js',
        stageBlocks: {scene: {opcode: 'blockeditordemo_scene', next: null, parent: null,
            inputs: {PROPERTIES: [1, [10, JSON.stringify({label: 'Opening', duration: 2})]]},
            fields: {}, shadow: false, topLevel: true, x: 40, y: 40}}
    });
    await page.addInitScript(() => {window.showSaveFilePicker = undefined;});
    await openProjectURL(page, baseURL, bytes, flags);
    await approveSample(page, source);
    await selectBackdrop(page);
    return source;
};

const openEditor = async page => {
    await page.getByRole('button', {name: 'ブロックを編集', exact: true}).click();
    await expect(modal(page)).toBeVisible();
    await expect(modal(page)).toHaveAccessibleName(/scene properties.*を編集$/);
};

const expectValue = async (page, value) => {
    await expect(label(page)).toHaveValue(value.label);
    await expect(duration(page)).toHaveValue(String(value.duration));
};

const blockText = page => page.locator(iconSelector).evaluate(icon => icon.closest('.blocklyDraggable').textContent);

test('専用エディターの検証・保存・キャンセルと実sb3の保存/再読込', async ({
    page, baseURL, browser, contextOptions, userAgent, viewport, locale, evidence
}, testInfo) => {
    evidence.stage('sample-ui');
    // Copy-save and SB3-open commands belong to Plus layout; the default-startup case stays unflagged.
    const source = await loadSample(page, baseURL, {twPlusStandardLayout: '1'});
    await expect(page.locator(iconSelector)).toHaveCount(1);
    await openEditor(page);
    await expectValue(page, {label: 'Opening', duration: 2});
    const original = await blockText(page);

    evidence.stage('validation');
    for (const [value, message] of [['0', 'must be >= 1'], ['61', 'must be <= 60']]) {
        await duration(page).fill(value);
        await expect(modal(page)).toContainText(message);
        await expect(save(page)).toBeDisabled();
        expect(await blockText(page)).toBe(original);
    }
    await duration(page).fill(String(savedValue.duration));
    await label(page).fill('');
    await expect(modal(page)).toContainText('must have required property');
    await expect(save(page)).toBeDisabled();
    expect(await blockText(page)).toBe(original);

    evidence.stage('save-and-cancel');
    await label(page).fill(savedValue.label);
    await expect(save(page)).toBeEnabled();
    await save(page).click();
    await expect(modal(page)).toHaveCount(0);
    await openEditor(page);
    await expectValue(page, savedValue);
    const committed = await blockText(page);
    await label(page).fill('破棄する下書き');
    await duration(page).fill('13');
    await cancel(page).click();
    await expect(modal(page)).toHaveCount(0);
    expect(await blockText(page)).toBe(committed);
    await openEditor(page);
    await expectValue(page, savedValue);
    await cancel(page).click();

    evidence.stage('sb3-download');
    await page.getByPlaceholder('プロジェクトのタイトルを入力', {exact: true}).fill('block-editor-e2e');
    await page.getByText('ファイル', {exact: true}).click();
    const downloadPending = page.waitForEvent('download');
    await page.getByRole('button', {name: 'プロジェクトのコピーを保存…', exact: true}).click();
    await page.getByRole('dialog', {name: 'プロジェクトのコピーを保存'}).getByRole('button', {name: '保存', exact: true}).click();
    const download = await downloadPending;
    expect(download.suggestedFilename()).toBe('block-editor-e2e.sb3');
    const filename = testInfo.outputPath('roundtrip.sb3');
    await download.saveAs(filename);
    const bytes = await fs.readFile(filename);
    await testInfo.attach('roundtrip.sb3', {path: filename, contentType: 'application/octet-stream'});
    evidence.stage('sb3-data-check');
    const zip = await JSZip.loadAsync(bytes, {checkCRC32: true});
    const project = JSON.parse(await zip.file('project.json').async('string'));
    const blocks = project.targets.flatMap(target => Object.values<any>(target.blocks));
    const scenes = blocks.filter(block => block.opcode === 'blockeditordemo_scene');
    expect(scenes).toHaveLength(1);
    expect(JSON.parse(scenes[0].inputs.PROPERTIES[1][1])).toEqual(savedValue);
    for (const key of ['draft', 'schema', 'revision', 'editorId']) expect(scenes[0]).not.toHaveProperty(key);
    const extension = project.turboWarpPlus.extensions.find(spec => spec.id === 'blockeditordemo');
    expect(extension).toMatchObject({execution: 'unsandboxed', source: {type: 'embedded-file'},
        sha256: createHash('sha256').update(source).digest('hex')});
    expect(await zip.file(extension.source.path).async('string')).toBe(source);
    await testInfo.attach('sb3-check.json', {body: JSON.stringify({
        size: bytes.length,
        sha256: createHash('sha256').update(bytes)
            .digest('hex'),
        savedValue
    }, null, 2),
    contentType: 'application/json'});

    evidence.stage('reload-route');
    const reloadedContext = await browser.newContext({...contextOptions, baseURL, userAgent, viewport, locale});
    let reloadSucceeded = false;
    try {
        let reloaded = await reloadedContext.newPage();
        evidence.observe(reloaded);
        if (testInfo.project.name === 'chromium-file-input') {
            await start(reloaded, '&twPlusStandardLayout=1');
            // The app uses file input for Android user agents even when the native API exists.
            expect(await reloaded.evaluate(() => navigator.userAgent)).toContain('Android');
            await reloaded.getByText('ファイル', {exact: true}).click();
            const chooserPending = reloaded.waitForEvent('filechooser');
            const newProjectPending = reloadedContext.waitForEvent('page');
            await reloaded.getByText('SB3ファイルを開く…', {exact: true}).click();
            await (await chooserPending).setFiles(filename);
            // File opens in a separate Editor tab, so check approval and restored data there.
            reloaded = await newProjectPending;
            evidence.observe(reloaded);
        } else if (testInfo.project.name === 'chrome-macos-native') {
            await start(reloaded, '&twPlusStandardLayout=1');
            expect(await reloaded.evaluate(() => typeof window.showOpenFilePicker)).toBe('function');
            expect(await reloaded.evaluate(() => navigator.userAgent)).not.toContain('Android');
            await reloaded.bringToFront();
            await reloaded.getByText('ファイル', {exact: true}).click();
            // Start the real picker without waiting for the browser to handle a native modal.
            await reloaded.getByText('SB3ファイルを開く…', {exact: true}).click({noWaitAfter: true});
            evidence.stage('native-os-picker');
            await selectNativeProject(browser, filename, testInfo);
            evidence.nativeSelected();
            await testInfo.attach('native-picker.json', {body: JSON.stringify({
                route: 'File System Access API / macOS Open panel',
                nativeOSPicker: 'selected-file',
                APIReplaced: false
            }),
            contentType: 'application/json'});
        } else {
            await openProjectURL(reloaded, baseURL, bytes, {twPlusStandardLayout: '1'});
        }
        evidence.stage('extension-security');
        await approveSample(reloaded, source);
        await selectBackdrop(reloaded);
        await expect(reloaded.locator(iconSelector)).toHaveCount(1);
        evidence.stage('restored-form');
        await openEditor(reloaded);
        await expectValue(reloaded, savedValue);
        await duration(reloaded).fill('0');
        await expect(save(reloaded)).toBeDisabled();
        await expect(modal(reloaded)).toContainText('must be >= 1');
        await cancel(reloaded).click();
        await openEditor(reloaded);
        await expectValue(reloaded, savedValue);
        await testInfo.attach('restored.png', {body: await reloaded.screenshot(), contentType: 'image/png'});
        reloadSucceeded = true;
        evidence.stage('completed');
        if (testInfo.project.name === 'chrome-macos-native') {
            evidence.nativePassed();
            await testInfo.attach('native-restoration.json', {body: JSON.stringify({
                nativeOSPicker: 'passed', savedValue, restored: true
            }),
            contentType: 'application/json'});
        }
    } finally {
        try {
            if (!reloadSucceeded) {
                const lastPage = reloadedContext.pages().at(-1);
                if (lastPage && !lastPage.isClosed()) {
                    await testInfo.attach('reload-failure.png', {
                        body: await lastPage.screenshot(), contentType: 'image/png'
                    });
                }
            }
        } finally {
            // Playwright Test manages traces for contexts created through the browser fixture.
            await reloadedContext.close();
        }
    }
});

test('通常起動で専用エディターを利用できる', async ({page, baseURL, evidence}) => {
    evidence.stage('standard-default');
    await loadSample(page, baseURL);
    await expect(page.locator(iconSelector)).toHaveCount(1);
    await openEditor(page);
    await expect(modal(page)).toBeVisible();
    await cancel(page).click();
    await expect(modal(page)).toHaveCount(0);
});
