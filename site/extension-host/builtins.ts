/**
 * The extensions this distribution builds into the VM itself, as the packages that own them
 * provide them. The editor registers them in `plus-integration.ts`; a project that uses them has
 * no source to embed, so the Packager hands it to this build's own page, and the HTML it makes
 * registers them in its runtime (`runtime.ts`).
 */

import {EXTENSION_ID as ACTOR_STATE_EXTENSION_ID, registerActorStateExtension} from '@kubohiroya/turbowarp-plus-editor-actor-state';
import * as stageControls from '@kubohiroya/turbowarp-plus-editor-workbench/stage-controls';
import {GUIDE_EXTENSION_ID, createGuideExtensionClass} from '@kubohiroya/turbowarp-plus-editor-guide/extension';

// The previous workbench pin exposes stage controls only. Keep that pin usable for rollback.
export const {stageRuntime} = Object.assign({stageRuntime: undefined}, stageControls);

/** The IDs the Packager checks a project without a Plus Manifest against. */
export const plusBuiltinExtensions: readonly string[] = Object.freeze([
    ACTOR_STATE_EXTENSION_ID, GUIDE_EXTENSION_ID, ...(stageRuntime ? [stageRuntime.STAGE_ID] : [])
]);

/**
 * Register the built-in extensions in a built HTML's VM, before its project loads. The player has
 * no editor to guide, so the guide's blocks run with no guide open, as they do in the editor then.
 */
export const registerPackagedBuiltins = (vm, locale: string) => {
    stageRuntime?.registerStagePlayer(vm, locale, globalThis.window);
    registerActorStateExtension(vm, {locale});
    vm.extensionManager.addBuiltinExtension(GUIDE_EXTENSION_ID, createGuideExtensionClass(() => null, () => locale, () => vm.runtime));
};
