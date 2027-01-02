import type {CheckRelay, Relay} from './relay-health.cts';
const {checkRelay}: {checkRelay: CheckRelay} = require('./relay-health.cts');
const assert = require('node:assert/strict');
const {test} = require('node:test');

const admitted: Relay = {
    host: {state: 'open', attempts: 1, errors: 0, sent: 1, received: 7},
    guest: {state: 'open', attempts: 1, errors: 0, sent: 4, received: 1}
};
const leaving: Relay = {
    host: {...admitted.host, sent: 2, received: 9},
    guest: {...admitted.guest, sent: 8, received: 2}
};

test('admission accepts one or more frames in each direction', () => {
    checkRelay(admitted);
});

test('leaving compares each peer and direction with its own admission count', () => {
    checkRelay(leaving, admitted);
});

for (const side of ['host', 'guest'] as const) {
    for (const phase of ['after admission', 'before leaving'] as const) {
        const baseline = phase === 'after admission' ? undefined : admitted;
        const healthy = baseline ? leaving : admitted;

        function reject(name: string, patch: Partial<Relay[typeof side]>, field: string) {
            test(`${side} ${phase} rejects ${name}`, () => {
                const relay = {...healthy, [side]: {...healthy[side], ...patch}};
                assert.throws(() => checkRelay(relay, baseline), new RegExp(`${side} WebSocket ${phase}: ${field}`));
            });
        }

        for (const state of ['idle', 'connecting', 'closed']) {
            reject(state, {state}, 'state');
        }
        reject('no connection attempt', {attempts: 0}, 'connection attempts');
        reject('a reopened connection', {attempts: 2}, 'connection attempts');
        reject('a socket error', {errors: 1}, 'errors');

        for (const direction of ['sent', 'received'] as const) {
            const count = baseline?.[side][direction] ?? 0;
            reject(`no new frames ${direction}`, {[direction]: count}, `frames ${direction}`);
            if (baseline) {
                reject(`decreasing frames ${direction}`, {[direction]: count - 1}, `frames ${direction}`);
            }
        }
    }
}
