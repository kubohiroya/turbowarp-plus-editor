import type {CandidateChecks} from './direct-candidates.cts';
const {checkDirectCandidates}: CandidateChecks = require('./direct-candidates.cts');
const assert = require('node:assert/strict');
const {test} = require('node:test');

const direct = {gathering: 'complete', direct: 1, mdns: 0};
const mixed = {gathering: 'complete', direct: 2, mdns: 3};

test('one direct host candidate on each side is enough', () => {
    checkDirectCandidates({host: direct, guest: direct});
});

test('mDNS candidates can coexist with direct candidates', () => {
    checkDirectCandidates({host: mixed, guest: mixed});
});

for (const side of ['host', 'guest'] as const) {
    const label = side === 'host' ? 'Host' : 'Guest';
    for (const [name, missing] of [
        ['no candidates', {gathering: 'complete', direct: 0, mdns: 0}],
        ['only mDNS candidates', {gathering: 'complete', direct: 0, mdns: 3}],
        ['a gathering error', {gathering: 'error', direct: 0, mdns: 0}]
    ] as const) {
        test(`rejects ${name} on the ${side} even when the other side is healthy`, () => {
            const candidates = {host: mixed, guest: mixed, [side]: missing};
            assert.throws(() => checkDirectCandidates(candidates), new RegExp(`${label} needs a direct host candidate`));
        });
    }
}
