import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {fileURLToPath} from 'node:url';
import {parse} from 'yaml';
import {releaseTarget} from '../scripts/ci/release-target.ts';
import {requireReleaseVerification} from '../scripts/ci/release-verification.ts';
import {selectExecution} from '../scripts/ci/verification-execution.ts';

const base = 'b'.repeat(40);
const revision = 'a'.repeat(40);
const scoped = (checks: string[]) => ({mode: 'scoped', reason: 'matched-paths', checks, base});
const select = (plan, options = {}) => selectExecution({enabled: true, release: false, main: false, plan, ...options});

test('flag off selects legacy and stable releases select full verification regardless of the flag', () => {
    const plan = scoped(['documentation']);
    assert.equal(select(plan, {enabled: false}).mode, 'legacy');
    assert.equal(select(plan, {enabled: false, main: true}).mode, 'legacy');
    for (const enabled of [true, false]) {
        assert.deepEqual(select(plan, {enabled, release: true}), {mode: 'full', reason: 'stable-release'});
    }
    assert.deepEqual(select({mode: 'full', reason: 'unclassified-path', checks: []}),
        {mode: 'full', reason: 'unclassified-path'});
});

test('documentation needs only Git and a selected GUI check needs npm and the GUI', () => {
    assert.deepEqual(select(scoped(['documentation'])), {
        mode: 'scoped', reason: 'matched-paths', base, checks: ['documentation'], reused: [],
        needsNpm: false, needsGui: false
    });
    const gui = select(scoped(['gui-integration']));
    assert.deepEqual(gui.checks, ['gui-integration']);
    assert.ok(gui.needsNpm && gui.needsGui);
});

test('main runs missing items and its own build even if supplied matching evidence for the build', () => {
    const plan = scoped(['typecheck', 'unit', 'gui-integration', 'site-build']);
    const execution = select(plan, {main: true, evidence: {reason: 'verified-items',
        reusable: ['typecheck', 'gui-integration', 'site-build', 'project-tools']}});
    assert.deepEqual(execution.reused, ['typecheck', 'gui-integration']);
    assert.deepEqual(execution.checks, ['unit', 'site-build']);
    assert.equal(execution.needsGui, true);

    const partial = select(plan, {main: true, evidence: {reason: 'verified-items', reusable: ['typecheck']}});
    assert.deepEqual(partial.checks, ['unit', 'gui-integration', 'site-build']);
});

test('missing, mismatched or unavailable evidence returns main to full verification', () => {
    const plan = scoped(['project-tools', 'site-build']);
    for (const reason of [undefined, 'no-verified-pr-run', 'missing-compatible-evidence', 'invalid-evidence',
        'unverified-attempt', 'evidence-unavailable']) {
        assert.deepEqual(select(plan, {main: true, evidence: reason && {reason, reusable: ['project-tools']}}),
            {mode: 'full', reason: reason ?? 'missing-evidence'});
    }
});

test('an allowlisted main push can reuse every non-build check from the exact successful PR tree', () => {
    const plan = {...scoped(['documentation', 'site-build']), mode: 'full', exactMainReuse: true};
    const reusable = ['typecheck', 'package', 'unit', 'infrastructure', 'extension-host', 'gui-integration', 'project-tools'];
    const evidence = {reason: 'verified-items', reusable};
    const options = {enabled: false, main: true, exactMain: true, evidence};
    assert.deepEqual(select(plan, options), {
        mode: 'scoped', reason: 'exact-main-tree', base, checks: ['documentation', 'site-build'],
        reused: reusable, needsNpm: true, needsGui: true
    });
    assert.equal(select(plan, {...options, main: false}).mode, 'legacy');
    assert.equal(select(plan, {...options, exactMain: false}).mode, 'legacy');
    assert.equal(select({...plan, exactMainReuse: false}, options).mode, 'legacy');
    assert.equal(select(plan, {...options, release: true}).reason, 'stable-release');
    assert.deepEqual(select(plan, {...options, evidence: undefined}), {mode: 'full', reason: 'missing-evidence'});
    assert.deepEqual(select(plan, {...options, evidence: {reason: 'verified-items', reusable: reusable.slice(1)}}),
        {mode: 'full', reason: 'incomplete-exact-tree-evidence'});
    assert.deepEqual(select(plan, {...options, evidence: {reason: 'invalid-evidence', reusable}}),
        {mode: 'full', reason: 'invalid-evidence'});
});

test('the final check rejects a skipped or missing selected step and incomplete release results', () => {
    const script = fileURLToPath(new URL('../scripts/ci/verification-execution.ts', import.meta.url));
    const run = (env: Record<string, string>) => spawnSync(process.execPath, [script, 'verify'], {
        encoding: 'utf8', env: {...process.env, CI_RELEASE_REVISION: '', CI_EXECUTION_MODE: 'scoped',
            CI_REQUIRED_CHECKS: '|typecheck|unit|', ...env}
    });
    const passing = JSON.stringify({typecheck: {outcome: 'success'}, 'unit-tests': {outcome: 'success'}});
    assert.equal(run({CI_STEP_OUTCOMES: passing}).status, 0);
    const skipped = run({CI_STEP_OUTCOMES: '{"typecheck":{"outcome":"success"}}'});
    assert.notEqual(skipped.status, 0);
    assert.match(skipped.stderr, /Missing successful checks: unit/);
    const incomplete = run({CI_RELEASE_REVISION: revision, CI_STEP_OUTCOMES: passing});
    assert.notEqual(incomplete.status, 0);
    assert.match(incomplete.stderr, /Missing successful checks:.*site-build/);
});

test('publication refuses stable tags without successful verification of their matching revision', () => {
    const release = {tag: 'v1.2.3', version: '1.2.3', revision, result: 'success'};
    assert.doesNotThrow(() => requireReleaseVerification(release));
    for (const result of ['failure', 'cancelled', 'skipped', '']) {
        assert.throws(() => requireReleaseVerification({...release, result}), /successful full verification/);
    }
    assert.throws(() => requireReleaseVerification({...release, tag: 'v1.2.4'}), /does not match/);
    assert.throws(() => requireReleaseVerification({...release, revision: 'main'}), /does not match/);
    assert.throws(() => requireReleaseVerification({tag: 'v1.2.3+build-name', version: '1.2.3+build-name',
        revision, result: 'skipped'}), /successful full verification/);
    assert.doesNotThrow(() => requireReleaseVerification({tag: 'v1.2.3-rc.1', version: '1.2.3-rc.1',
        revision, result: 'skipped'}));
});

test('a push to main releases only a version npm lacks, and a pushed tag always does', () => {
    const main = {refType: 'branch', refName: 'main', version: '1.2.3', published: () => ['1.2.2']};
    assert.deepEqual(releaseTarget(main), {release: true, tag: 'v1.2.3', stable: true});
    assert.deepEqual(releaseTarget({...main, published: () => ['1.2.2', '1.2.3']}), {release: false, tag: 'v1.2.3', stable: true});
    assert.deepEqual(releaseTarget({...main, version: '1.2.3-rc.1'}), {release: true, tag: 'v1.2.3-rc.1', stable: false});
    const unreachable = () => { throw new Error('registry unreachable'); };
    assert.throws(() => releaseTarget({...main, published: unreachable}), /registry unreachable/);
    const tag = {...main, refType: 'tag', published: unreachable};
    assert.deepEqual(releaseTarget({...tag, refName: 'v1.2.3'}), {release: true, tag: 'v1.2.3', stable: true});
    assert.equal(releaseTarget({...tag, refName: 'v1.2.3-rc.1'}).stable, false);
    assert.equal(releaseTarget({...tag, refName: 'v1.2.3+build-name'}).stable, true);
    assert.throws(() => releaseTarget({...main, refName: 'topic'}), /Only main/);
});

test('the stable release publisher is gated by a full check of the released commit', () => {
    const read = name => parse(readFileSync(new URL(`../.github/workflows/${name}.yml`, import.meta.url), 'utf8'));
    const ci = read('ci');
    const {on, jobs} = read('release');
    assert.deepEqual(on.push, {branches: ['main'], tags: ['v*']});
    assert.equal(jobs['verify-stable'].needs, 'target');
    assert.match(jobs['verify-stable'].if, /needs\.target\.outputs\.release == 'true' && needs\.target\.outputs\.stable == 'true'/);
    assert.equal(jobs['verify-stable'].uses, './.github/workflows/ci.yml');
    assert.equal(jobs['verify-stable'].with.release_revision, '${{ github.sha }}');
    assert.deepEqual(jobs.release.needs, ['target', 'verify-stable']);
    assert.match(jobs.release.if, /needs\.target\.outputs\.release == 'true'/);
    assert.match(jobs.release.if, /needs\.target\.outputs\.stable == 'false' && needs\.verify-stable\.result == 'skipped'/);
    assert.match(jobs.release.if, /needs\.verify-stable\.result == 'success'/);
    assert.match(jobs.release.if, /needs\.verify-stable\.result == 'skipped'/);
    for (const [command, check] of [['npm test', 'unit-tests'], ['npm run test:e2e:infrastructure', 'infrastructure-tests']]) {
        assert.equal(ci.jobs.check.steps.find(step => step.id === check)?.run, command);
        const repeated = jobs.release.steps.filter(step => step.run === command);
        assert.equal(repeated.length, 1);
        assert.equal(repeated[0].if, "needs.verify-stable.result == 'skipped'");
    }
    const preflight = jobs.release.steps.findIndex(step => step.run?.includes('release-verification.ts'));
    const pack = jobs.release.steps.findIndex(step => step.id === 'pack');
    const integration = jobs.release.steps.findIndex(step => step.run?.includes('publication.ts --release'));
    const tag = jobs.release.steps.findIndex(step => step.run?.includes('/git/refs'));
    assert.ok(preflight >= 0 && preflight < integration && integration < tag && tag < pack);
    assert.equal(jobs.release.env.RELEASE_TAG, '${{ needs.target.outputs.tag }}');
    // On a push to main the ref name is "main", which is never the tag.
    assert.doesNotMatch(JSON.stringify(jobs.release), /GITHUB_REF_NAME|github\.ref_name/);
    // The called run must not share a group with the normal main CI, which the publisher waits for.
    assert.match(ci.concurrency.group, /inputs\.release_revision && 'release-'/);
    assert.equal(ci.on.workflow_call.inputs.release_revision.required, true);
    const scope = ci.jobs.check.steps.find(step => step.id === 'scope');
    assert.match(scope.if, /inputs\.release_revision == ''/);
    assert.match(scope.if, /github\.event_name == 'push' && github\.ref == 'refs\/heads\/main'/);
    assert.match(scope.if, /TW_PLUS_CI_EXACT_MAIN_REUSE != '0'/);
    const outcomes = ci.jobs.check.steps.find(step => step.name === 'Require all selected verification to pass');
    assert.match(outcomes.if, /inputs\.release_revision != ''/);
    assert.match(outcomes.if, /steps\.scope\.outputs\.mode == 'scoped'/);
});

test('only normal main publishes a site archive and only GUI integration fetches its baseline', () => {
    const read = (name: string) => parse(readFileSync(new URL(`../.github/workflows/${name}.yml`, import.meta.url), 'utf8'));
    const steps = read('ci').jobs.check.steps;
    const proposed = steps.find(step => step.run === 'node scripts/ci/verification-plan.ts');
    assert.equal(proposed.if, "steps.scope.outcome != 'success'");
    assert.ok(steps.indexOf(proposed) > steps.findIndex(step => step.id === 'scope'));
    const archive = steps.find(step => step.with?.name?.startsWith('editor-site-'));
    const receipt = steps.find(step => step.with?.name?.includes('steps.verification-evidence.outputs.artifact'));
    assert.match(archive.if, /steps\.site-build\.outcome == 'success'/);
    assert.match(archive.if, /inputs\.release_revision == ''/);
    assert.match(archive.if, /github\.event_name == 'push' && github\.ref == 'refs\/heads\/main'/);
    assert.match(receipt.if, /steps\.verification-evidence\.outcome == 'success'/);
    const pages = read('pages').jobs.prepare.steps.find(step => step.uses?.startsWith('actions/download-artifact'));
    assert.match(pages.with.name, /^editor-site-/);

    const fetch = steps.find(step => step.run?.includes('git fetch --no-tags'));
    assert.equal(fetch.if, steps.find(step => step.id === 'gui-integration').if);
    assert.match(fetch.run, /relocation\.json/);
    assert.ok(steps.indexOf(fetch) < steps.findIndex(step => step.id === 'gui-integration'));
    assert.doesNotMatch(steps.find(step => step.name === 'Install the pinned host dependencies').run, /git fetch/);
});

test('workflows only run the selected browser suites for CI and Pages', () => {
    const directory = new URL('../.github/workflows/', import.meta.url);
    for (const name of ['ci', 'pages', 'release']) {
        const text = readFileSync(new URL(`${name}.yml`, directory), 'utf8');
        const allowed = ['infrastructure'];
        if (name === 'ci') allowed.push('packager');
        if (name === 'pages') allowed.push('pages-chat');
        const browserInstall = 'npx --no-install playwright install --with-deps --only-shell chromium';
        assert.doesNotMatch(name === 'pages' ? text.replace(browserInstall, '') : text, /playwright|\.browser\.ts|test:yaml:/, name);
        for (const [, suite] of text.matchAll(/test:e2e(?::([\w-]+))?/g)) assert.ok(allowed.includes(suite!), `${name}: ${suite}`);
    }
});

test('only a successful Pages deployment runs the live chat check against the selected revision', () => {
    const workflow = parse(readFileSync(new URL('../.github/workflows/pages.yml', import.meta.url), 'utf8'));
    const job = workflow.jobs['verify-chat'];
    assert.deepEqual(job.needs, ['prepare', 'deploy']);
    assert.deepEqual(job.permissions, {contents: 'read'});
    assert.equal(job.if, undefined);
    assert.ok(!job['continue-on-error']);
    const revision = '${{ needs.prepare.outputs.revision }}';
    const checkout = job.steps.find(step => step.uses?.startsWith('actions/checkout'));
    assert.equal(checkout.with.ref, revision);
    assert.equal(checkout.with['persist-credentials'], false);
    const check = job.steps.find(step => step.run === 'npm run test:e2e:pages-chat');
    assert.deepEqual(check.env, {
        E2E_BASE_URL: 'https://kubohiroya.github.io/turbowarp-plus-editor/', E2E_EXPECT_SITE_REVISION: revision
    });
    assert.equal(check.if, undefined);
    assert.ok(!check['continue-on-error']);
    assert.ok(!job.steps.some(step => step.uses?.startsWith('actions/upload-artifact')));
});

test('the same pinned save regression gates site builds and checks the deployed revision read-only', () => {
    const read = (file: string) => parse(readFileSync(new URL(`../.github/${file}.yml`, import.meta.url), 'utf8'));
    const action = './.github/actions/extension-save';
    const steps = read('workflows/ci').jobs.check.steps;
    const check = steps.find(step => step.uses === action);
    assert.equal(check.if, "steps.site-build.outcome == 'success'");
    assert.equal(check.env.E2E_GUI_ROOT, '${{ github.workspace }}/.host/scratch-gui');
    assert.ok(!check['continue-on-error']);
    const prepare = steps.find(step => step.uses === `${action}/prepare`);
    assert.equal(prepare.if, steps.find(step => step.id === 'site-build').if);
    assert.ok(steps.indexOf(prepare) < steps.findIndex(step => step.id === 'site-build'));
    assert.ok(steps.indexOf(check) > steps.findIndex(step => step.id === 'site-build'));
    assert.ok(steps.indexOf(check) < steps.findIndex(step => step.with?.name?.startsWith('editor-site-')));

    const deployed = read('workflows/pages').jobs['verify-extension-save'];
    assert.deepEqual(deployed.needs, ['prepare', 'deploy']);
    assert.deepEqual(deployed.permissions, {contents: 'read'});
    const revision = '${{ needs.prepare.outputs.revision }}';
    assert.equal(deployed.steps.find(step => step.uses?.startsWith('actions/checkout')).with.ref, revision);
    assert.deepEqual(deployed.steps.find(step => step.uses === action).env, {
        E2E_BASE_URL: 'https://kubohiroya.github.io/turbowarp-plus-editor/', E2E_EXPECT_SITE_REVISION: revision
    });

    const suite = read('actions/extension-save/action').runs.steps;
    const owner = suite.find(step => step.uses?.startsWith('actions/checkout')).with;
    assert.equal(owner.repository, 'kubohiroya/turbowarp-plus-editor-workbench');
    assert.match(owner.ref, /^[0-9a-f]{40}$/);
    assert.equal(owner['persist-credentials'], false);
    assert.equal(owner['sparse-checkout'], 'test/extension-save');
    assert.deepEqual(suite.filter(step => step.run?.startsWith('npm run')).map(step => step.run),
        ['npm run test:e2e:extension-save']);
});

test('the export page and catalog scenarios gate the built site before it can be published', () => {
    const {steps} = parse(readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8')).jobs.check;
    const check = steps.find(step => step.run === 'npm run test:e2e:packager');
    assert.equal(check.if, "steps.site-build.outcome == 'success'");
    assert.equal(check.env.E2E_GUI_ROOT, '${{ github.workspace }}/.host/scratch-gui');
    assert.ok(!check['continue-on-error']);
    // The save regression installs the browser that these scenarios use.
    assert.ok(steps.indexOf(check) > steps.findIndex(step => step.uses === './.github/actions/extension-save'));
    assert.ok(steps.indexOf(check) < steps.findIndex(step => step.with?.name?.startsWith('editor-site-')));
});
