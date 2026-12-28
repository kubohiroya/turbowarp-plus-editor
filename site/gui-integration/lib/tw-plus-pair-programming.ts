import React from 'react';
import {mountPairProgrammingControls, mountPairAccountControls} from '@kubohiroya/turbowarp-plus-editor-pair-programming';

// The pair-programming package owns these controls; the editor only gives each one a slot in the GUI.
type SlotProps = {vm: object; locale: string};
const slotFor = (mount: (element: HTMLElement, vm: object, locale: string) => () => void) => ({vm, locale}: SlotProps) => {
    const slot = React.useRef<HTMLDivElement>(null);
    React.useEffect(() => slot.current ? mount(slot.current, vm, locale) : undefined, [vm, locale]);
    return React.createElement('div', {ref: slot});
};
/** The driver's name, on the menu bar only while pair work is going on. */
export const PairProgrammingControls = slotFor(mountPairProgrammingControls);
const PairAccountControls = slotFor(mountPairAccountControls);
/** The GUI's menu bar calls this optional socket for the account avatar at its right end. */
export const renderAccountControls = (props: SlotProps) => React.createElement(PairAccountControls, props);
