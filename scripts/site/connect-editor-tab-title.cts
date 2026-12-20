module.exports = function (this: {query?: {projectView?: boolean}}, source: string) {
    const mount = 'render(<Interface />);';
    if (!source.includes(mount)) throw new Error('The pinned web editor entry has changed');
    const view = this?.query?.projectView;
    const imports = view ? `import {projectView} from '@kubohiroya/turbowarp-plus-editor-workbench/project-view';
import PlayerGUI from '../containers/gui.jsx';
import AppState from '../lib/app-state-hoc.jsx';
import LazyBlocks from '../lib/tw-lazy-scratch-blocks';
import connectBlocks from '../lib/blocks';
import defineDynamicBlock from '../lib/define-dynamic-block';
import {Theme} from '../lib/themes';
import {requestProjectUpload, onLoadedProject} from '../reducers/project-state';
const state = () => window.ReduxStore.getState().scratchGui.projectState.loadingState;
const viewer = projectView({
    Player: AppState(PlayerGUI),
    basePath: process.env.ROOT,
    loadBlocks: vm => LazyBlocks.load().then(() => connectBlocks(vm)),
    dynamicBlock: (blocks, category, entry, opcode) => defineDynamicBlock(blocks, category, entry, opcode, Theme.light),
    loading: () => window.ReduxStore.dispatch(requestProjectUpload(state())),
    loaded: success => window.ReduxStore.dispatch(onLoadedProject(state(), false, success))
});` : '';
    return source.replace(mount, `import {updateBrowserTabTitle} from '@kubohiroya/turbowarp-plus-editor-workbench/browser-tab-title';
${imports}
render(${view ? 'viewer || ' : ''}<Interface onUpdateProjectTitle={updateBrowserTabTitle} />);`);
};
