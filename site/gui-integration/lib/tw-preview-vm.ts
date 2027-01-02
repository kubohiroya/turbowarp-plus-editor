import VirtualMachine from 'scratch-vm';
import centralDispatch from 'scratch-vm/src/dispatch/central-dispatch.js';
import {createPreviewVmWithDispatch} from '@kubohiroya/turbowarp-extension-loader/scratch-vm/runtime';

const createPreviewVm = (VMClass = VirtualMachine): InstanceType<typeof VirtualMachine> => createPreviewVmWithDispatch(VMClass, centralDispatch);

export {createPreviewVmWithDispatch};
export default createPreviewVm;
