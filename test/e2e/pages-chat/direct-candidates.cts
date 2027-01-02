const {expect}: typeof import('@playwright/test') = require('@playwright/test');

type Candidates = {gathering: string; direct: number; mdns: number};

function checkDirectCandidates({host, guest}: Record<'host' | 'guest', Candidates>) {
    expect(host.direct, 'Host needs a direct host candidate').toBeGreaterThan(0);
    expect(guest.direct, 'Guest needs a direct host candidate').toBeGreaterThan(0);
}

export type CandidateChecks = {checkDirectCandidates: typeof checkDirectCandidates};
module.exports = {checkDirectCandidates};
