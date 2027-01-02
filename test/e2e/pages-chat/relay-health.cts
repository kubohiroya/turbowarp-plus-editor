const {expect}: typeof import('@playwright/test') = require('@playwright/test');

export type Relay = Record<'host' | 'guest', {
    state: string;
    attempts: number;
    sent: number;
    received: number;
    errors: number;
}>;

function checkRelay(relay: Relay, atAdmission?: Relay) {
    for (const side of ['host', 'guest'] as const) {
        const peer = relay[side];
        const label = `${side} WebSocket ${atAdmission ? 'before leaving' : 'after admission'}`;
        expect(peer.state, `${label}: state`).toBe('open');
        expect(peer.attempts, `${label}: connection attempts`).toBe(1);
        expect(peer.errors, `${label}: errors`).toBe(0);
        // Frame totals vary with heartbeats and attachment chunking.
        for (const direction of ['sent', 'received'] as const) {
            expect(peer[direction], `${label}: frames ${direction}`).toBeGreaterThan(atAdmission?.[side][direction] ?? 0);
        }
    }
}

export type CheckRelay = typeof checkRelay;
module.exports = {checkRelay};
