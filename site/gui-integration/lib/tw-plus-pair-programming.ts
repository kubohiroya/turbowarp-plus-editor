import React from 'react';
import {mountPairProgrammingControls, mountPairAccountControls} from '@kubohiroya/turbowarp-plus-editor-pair-programming';

// The pair-programming package owns these controls; the editor only gives each one a slot in the GUI.
type SlotProps = {vm: object; locale: string};
type PairButtonProps = SlotProps & {
    /** A stable function, so a re-render keeps the mounted button; it opens a project folder for the VM. */
    openFolder?: (vm: object, locale: string) => void;
};
const slotFor = <P extends SlotProps>(mount: (element: HTMLElement, props: P) => () => void, keys: (props: P) => unknown[]) =>
    (props: P) => {
        const slot = React.useRef<HTMLDivElement>(null);
        React.useEffect(() => slot.current ? mount(slot.current, props) : undefined, keys(props));
        return React.createElement('div', {ref: slot});
    };
export const PairProgrammingControls = slotFor<PairButtonProps>((element, {vm, locale, openFolder}) =>
    mountPairProgrammingControls(element, vm, locale, openFolder ? {openFolder: () => openFolder(vm, locale)} : {}),
({vm, locale, openFolder}) => [vm, locale, openFolder]);
const PairAccountControls = slotFor<SlotProps>((element, {vm, locale}) => mountPairAccountControls(element, vm, locale),
    ({vm, locale}) => [vm, locale]);
/** The GUI's menu bar calls this optional socket for the account avatar at its right end. */
export const renderAccountControls = (props: SlotProps) => React.createElement(PairAccountControls, props);
