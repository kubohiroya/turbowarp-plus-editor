import {execFileSync} from 'node:child_process';
import {appendFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {isPrerelease} from './release-verification.ts';

/**
 * Whether a push releases, and under which tag. A pushed tag always does; a push to main does when
 * npm does not have the package.json version yet. `published` is asked only for a push to main.
 */
export function releaseTarget({refType, refName, version, published}: {
    refType: string | undefined; refName: string | undefined; version: string; published: () => string[];
}) {
    if (refType === 'tag' && refName) return {release: true, tag: refName, stable: !isPrerelease(refName)};
    if (refType !== 'branch' || refName !== 'main') throw new Error('Only main and version tags are released');
    return {release: !published().includes(version), tag: `v${version}`, stable: !isPrerelease(version)};
}

/** The published versions. A registry failure throws, so it never looks like a version npm does not have. */
function publishedVersions(name: string): string[] {
    const versions: unknown = [JSON.parse(execFileSync('npm', ['view', name, 'versions', '--json', '--prefer-online'],
        {encoding: 'utf8'}))].flat();
    if (!Array.isArray(versions) || !versions.length || !versions.every(each => typeof each === 'string')) {
        throw new Error('Cannot read the published versions');
    }
    return versions;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const {GITHUB_REF_TYPE: refType, GITHUB_REF_NAME: refName, GITHUB_OUTPUT, GITHUB_STEP_SUMMARY} = process.env;
    const {name, version} = (await import('../../package.json', {with: {type: 'json'}})).default;
    const target = releaseTarget({refType, refName, version, published: () => publishedVersions(name)});
    const lines = Object.entries(target).map(([key, value]) => `${key}=${value}\n`).join('');
    if (GITHUB_OUTPUT) appendFileSync(GITHUB_OUTPUT, lines);
    if (GITHUB_STEP_SUMMARY) appendFileSync(GITHUB_STEP_SUMMARY, `${name}@${version}: release=${target.release}\n`);
    process.stdout.write(lines);
}
