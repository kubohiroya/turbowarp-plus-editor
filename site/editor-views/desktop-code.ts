import {createDesktopCode} from '@kubohiroya/turbowarp-plus-editor-code-views/desktop-code';
import {layoutPreference} from '../editor-layout/config.ts';
import {createDesktopPanelHost} from '../editor-layout/desktop-panel-host.ts';

export const {desktopCodeEnabled, openDesktopCode, attachDesktopCode} = createDesktopCode({
    host: createDesktopPanelHost('code', 'twPlusCodePopout', 830, 600, false),
    layoutMenu: layoutPreference.read()
});
