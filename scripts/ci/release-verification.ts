import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

/** A version or tag such as 1.2.3-rc.1. One with a build name (1.2.3+name) gets the full verification of a stable one. */
export const isPrerelease = (version: string) => version.includes('-') && !version.includes('+');

export function requireReleaseVerification({tag, version, revision, result}: {
    tag: string; version: string; revision: string; result: string;
}) {
    if (tag !== `v${version}` || !/^[0-9a-f]{40}$/.test(revision)) {
        throw new Error('Release tag, package version or source revision does not match');
    }
    if (result !== 'success' && !(isPrerelease(version) && result === 'skipped')) {
        throw new Error('Publication requires successful full verification of the tagged revision');
    }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const {RELEASE_TAG: tag, GITHUB_SHA: revision, FULL_VERIFICATION_RESULT: result} = process.env;
    const {version} = (await import('../../package.json', {with: {type: 'json'}})).default;
    requireReleaseVerification({tag, version, revision, result});
    const head = execFileSync('git', ['rev-parse', 'HEAD'], {encoding: 'utf8'}).trim();
    if (head !== revision) throw new Error('Release checkout does not match the tagged revision');
}
