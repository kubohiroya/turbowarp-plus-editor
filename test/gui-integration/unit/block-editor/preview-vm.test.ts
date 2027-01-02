import assert from 'node:assert/strict';
import {test} from 'node:test';
import VirtualMachine from 'scratch-vm';
import centralDispatch from 'scratch-vm/src/dispatch/central-dispatch.js';
import createPreviewVm from '../../../../site/gui-integration/lib/tw-preview-vm.ts';

const entries = services => ['runtime', 'extensions'].map(key => Object.getOwnPropertyDescriptor(services, key));

test('the preview uses the GUI VM and leaves its central dispatch connected to the editor', t => {
    const before = entries(centralDispatch.services);
    const preview = createPreviewVm();
    t.after(() => preview.quit());
    assert.ok(preview instanceof VirtualMachine);
    assert.deepEqual(entries(centralDispatch.services), before);
});
