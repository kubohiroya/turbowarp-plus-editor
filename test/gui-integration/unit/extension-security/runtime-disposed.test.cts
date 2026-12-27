require('./helpers.cts');
const {test} = require('node:test');
const assert = require('node:assert/strict');
const EventEmitter = require('node:events');
const SecurityManager = require('../../../src/containers/tw-security-manager.jsx').default.WrappedComponent;
const SecurityModals = require('../../../src/lib/tw-security-manager-constants').default;

function fixture() {
    const runtime = new EventEmitter();
    const manager = new SecurityManager({vm: {runtime}, securityManager: {}});
    // Apply state synchronously instead of mounting the component.
    manager.setState = update => {
        manager.state = {...manager.state, ...(typeof update === 'function' ? update(manager.state) : update)};
    };
    runtime.on('RUNTIME_DISPOSED', manager.handleRuntimeDisposed);
    const settle = () => new Promise(resolve => setImmediate(resolve));
    return {runtime, manager, settle};
}

test('closing the project denies an open permission prompt and forgets earlier grants', async () => {
    const {runtime, manager, settle} = fixture();
    const granted = manager.canRecordAudio();
    await settle();
    assert.equal(manager.state.type, SecurityModals.RecordAudio);
    manager.handleAllowed();
    assert.equal(await granted, true);
    assert.equal(await manager.canRecordAudio(), true);

    runtime.emit('RUNTIME_DISPOSED');
    const asked = manager.canRecordAudio();
    await settle();
    assert.equal(manager.state.type, SecurityModals.RecordAudio);
    runtime.emit('RUNTIME_DISPOSED');
    assert.equal(await asked, false);
});
