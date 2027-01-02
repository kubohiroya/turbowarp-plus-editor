/** Host extensions that require the Plus runtime when packaging an SB3 without a manifest. */
import {QUERY_EXTENSION_IDS, registerQueryExtensions} from '@kubohiroya/turbowarp-plus-editor-workbench/query-host';
import {createStageGuideHost} from '@kubohiroya/turbowarp-plus-editor-guide/stage';
import {EXTENSION_ID as ACTOR_STATE_EXTENSION_ID, registerActorStateExtension} from '@kubohiroya/turbowarp-plus-editor-actor-state';
import * as stageControls from '@kubohiroya/turbowarp-plus-editor-workbench/stage-controls';
import {GUIDE_EXTENSION_ID, createGuideExtensionClass} from '@kubohiroya/turbowarp-plus-editor-guide/extension';
import {RECORDER_EXTENSION_ID, createRecorderExtensionClass} from '@kubohiroya/turbowarp-plus-editor-recorder';

export const {stageRuntime} = stageControls;

export const plusBuiltinExtensions: readonly string[] = Object.freeze([
    ACTOR_STATE_EXTENSION_ID, GUIDE_EXTENSION_ID, RECORDER_EXTENSION_ID, stageRuntime.STAGE_ID, ...QUERY_EXTENSION_IDS
]);

/** The player resolves the same extension IDs as the editor, without opening a guide. */
export const registerPackagedBuiltins = (vm, locale: string) => {
    const {offer} = stageRuntime.editorExtensions(vm);
    stageRuntime.registerStagePlayer(vm, locale, globalThis.window);
    registerQueryExtensions(vm, {offer, getLocale: () => locale, environment: {mode: 'packaged', platform: 'web'}});
    registerActorStateExtension(vm, {locale, offer});
    offer(RECORDER_EXTENSION_ID, createRecorderExtensionClass(() => locale));
    const guide = createStageGuideHost(vm, stageRuntime.stageController(vm)?.layout);
    offer(GUIDE_EXTENSION_ID, createGuideExtensionClass(() => null, () => locale, () => vm.runtime, undefined, undefined, guide));
};
