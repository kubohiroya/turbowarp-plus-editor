import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import {SpriteTargetTabsContext} from '@kubohiroya/turbowarp-plus-editor-workbench/sprite-tabs';
import {WindowLayoutContext} from '../../../../site/editor-layout/context.ts';
import {registerHostBlockShapes} from '../../../../site/gui-integration/lib/tw-plus-integration-points.ts';
import {attachHostScriptTransfer, hostStageTransferMenu} from '../../../../site/gui-integration/lib/tw-plus-transfer.ts';

test('without a host transfer leaves upstream workspace and stage menus alone', () => {
    const workspace = {};
    assert.equal(attachHostScriptTransfer({workspace}, null, undefined), null);
    assert.deepEqual(workspace, {});
    assert.equal(hostStageTransferMenu({}, {}), null);
});

test('disposing a workspace releases both the Backpack drop and script transfer attachments', () => {
    const context = {workspace: {}};
    const disposed = [];
    const integration = {scriptTransfer: {attach: () => ({dispose: () => disposed.push('script')})}};
    const attachment = attachHostScriptTransfer(context, integration, supplied => {
        assert.equal(supplied, context);
        return {dispose: () => disposed.push('backpack')};
    });
    attachment.dispose();
    assert.deepEqual(disposed, ['backpack', 'script']);
});

test('the host receives the GUI context and supplies stage actions through the native menu components', () => {
    const context = {vm: {}, ScratchBlocks: {}, workspace: {}, document: {}, Zip: {}, deserializeBlocks () {}};
    const bridge = {dispose () {}};
    const onExport = () => {};
    const onImport = () => {};
    const menu = {contextItems: [{label: 'export', onClick: onExport}], backdropItems: [{label: 'import', onClick: onImport}]};
    const integration = {scriptTransfer: {
        attach: supplied => { assert.equal(supplied, context); return bridge; },
        stageMenu: supplied => { assert.equal(supplied, context); return menu; }
    }};
    assert.equal(attachHostScriptTransfer(context, integration, undefined), bridge);
    const stageMenu = hostStageTransferMenu(context, integration);
    const nativeIcon = {};
    assert.deepEqual(stageMenu.backdropButtons(nativeIcon), [{title: 'import', img: nativeIcon, onClick: onImport}]);

    const primitives = {ContextMenuTrigger: () => null, ContextMenu: () => null, MenuItem: () => null};
    const stage = 'stage';
    const trigger = stageMenu.wrap(stage, primitives);
    assert.equal(trigger.type, primitives.ContextMenuTrigger);
    const [content, renderedMenu] = trigger.props.children;
    assert.equal(content, stage);
    assert.equal(renderedMenu.type, primitives.ContextMenu);
    assert.equal(trigger.props.id, renderedMenu.props.id);
    assert.equal(renderedMenu.props.children[0].type, primitives.MenuItem);
    assert.equal(renderedMenu.props.children[0].props.onClick, onExport);
    const [icon, label] = renderedMenu.props.children[0].props.children.props.children;
    assert.equal(icon.type, 'svg');
    assert.equal(icon.props['aria-hidden'], 'true');
    assert.equal(label, 'export');
});

test('the host chooses the compact backdrop menu items from its layout context', () => {
    const {createElement: element} = React;
    const group = ({children}) => element('div', null, children);
    const primitives = {ContextMenuTrigger: group, ContextMenu: group, MenuItem: group};
    const menu = {
        contextItems: [{label: 'Export Stage'}],
        backdropItems: [{label: 'Import Stage (add)'}]
    };
    const bridge = hostStageTransferMenu({}, {scriptTransfer: {stageMenu: () => menu}});
    const tile = element('button', null, 'Backdrops');
    const render = plusLayout => ReactDOMServer.renderToStaticMarkup(element(WindowLayoutContext.Provider, {value: {plusLayout, showUndock: false, locale: 'en'}},
        bridge.wrapBackdropTile(tile, primitives)));
    assert.equal(render(false), '<button>Backdrops</button>');
    assert.match(render(true), /Backdrops.*Export Stage/);
    assert.doesNotMatch(render(true), /Import Stage/);
});

test('Dockview opens the backdrop from its menu without a script transfer host', () => {
    const {createElement: element} = React;
    const group = ({children}) => element('div', null, children);
    const primitives = {ContextMenuTrigger: group, ContextMenu: group, MenuItem: group, contextMenuPrimitives: {
        MenuItem: group, SubMenu: group, itemClassName: 'item', menuClassName: 'menu'
    }};
    const bridge = hostStageTransferMenu({}, null, true);
    const tile = element('button', null, 'Backdrops');
    const tabs = {locale: 'en', list: () => [], select() {}, activate() {}};
    const render = plusLayout => ReactDOMServer.renderToStaticMarkup(
        element(WindowLayoutContext.Provider, {value: {plusLayout, showUndock: false, locale: 'en'}},
            element(SpriteTargetTabsContext.Provider, {value: tabs}, bridge.wrapBackdropTile(tile, primitives))));
    assert.equal(bridge.wrap(tile, primitives), tile);
    assert.equal(render(false), '<button>Backdrops</button>');
    assert.match(render(true), /Backdrops.*Open/);
});


test('the finished menu is the host\'s once ScratchBlocks exists, and the GUI\'s without a host', () => {
    const shown: unknown[] = [];
    const show = (_event, items) => shown.push(items.map(item => item.text));
    const ContextMenu = {show};
    registerHostBlockShapes({ContextMenu}, {});
    assert.equal(ContextMenu.show, show);
    registerHostBlockShapes({ContextMenu}, {scriptTransfer: {finalizeMenu: () => [{text: 'Host paste'}]}});
    ContextMenu.show({}, [{text: 'Paste'}]);
    assert.deepEqual(shown, [['Host paste']]);
});
