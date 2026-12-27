require('./helpers.cts');
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');
const {default:reducer,LoadingState}=require('../../../src/reducers/project-state');
let markExtensionLoadFailure;
let recoverProjectLoad;
before(async () => {
    const {reduceProjectState}=await import('@kubohiroya/turbowarp-plus-editor-workbench/gui-project-load');
    globalThis.__TW_GUI_HOST__={reduceProjectState};
    ({recoverProjectLoad}=await import('../../../../site/gui-integration/lib/tw-extension-security-cancel.ts'));
    ({markExtensionLoadFailure}=await import('../../../../site/gui-integration/lib/tw-plus-extension-load-failure.ts'));
});
after(()=>{delete globalThis.__TW_GUI_HOST__;});

/** Fail a load with the GUI's own project state, and say what became of it. */
const recover=error=>{
    const dom=new JSDOM('',{url:'http://localhost/editor.html?project_url=https://example.test/project.sb3#123'});
    dom.window.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
    let state={loadingState:LoadingState.LOADING_VM_WITH_ID,projectId:'123',projectData:'old',error:null};
    let closed=0;
    dom.window.ReduxStore={dispatch:action=>{state=reducer(state,action);}};
    globalThis.window=dom.window;
    try {
        const recovered=recoverProjectLoad(error,()=>{closed++;});
        const outcome=dom.window.document.querySelector('[data-testid="project-load-failure"]')?.dataset.outcome;
        return {recovered,closed,outcome,loadingState:state.loadingState,projectId:state.projectId};
    } finally {dom.window.close();delete globalThis.window;}
};

test('a refused or failed extension stops the load in the GUI, and other errors stay with the GUI',()=>{
    const stopped={recovered:true,closed:1,loadingState:LoadingState.NOT_LOADED,projectId:'123'};
    assert.deepEqual(recover(markExtensionLoadFailure(Object.assign(new Error('Declined'),{code:'TRUST_DENIED'}))),
        {...stopped,outcome:'cancelled'});
    assert.deepEqual(recover(markExtensionLoadFailure(new Error('Host load failed'))),{...stopped,outcome:'failed'});
    assert.deepEqual(recover(new Error('Invalid project')),{recovered:false,closed:0,outcome:undefined,
        loadingState:LoadingState.LOADING_VM_WITH_ID,projectId:'123'});
});
