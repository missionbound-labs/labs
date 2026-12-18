// @ts-check
// Explicit opt-in: node --test webmcp.test.mjs. Uses real Chrome, no model calls.
import test from 'node:test';
import assert from 'node:assert/strict';
import { desk } from './desk.mjs';
import { run } from './run.mjs';
import { browserDesk } from './webmcp.mjs';
import { compile,template } from './design.mjs';

for(const fallback of [false,true])for(const projection of ['scene','actions','press']){
  test('Chrome WebMCP · '+(fallback?'polyfill':'auto')+' · '+projection,async t=>{
    const draft=template();
    draft.projection=projection;
    draft.scenes[0].notes='A <script> note is plain text.';
    draft.scenes[1].actions.push({name:'dispute_fee',label:'Dispute fee',description:'Ask support',effect:'go',to:'support'});
    const built=compile(draft);
    assert.ok('design' in built);
    const sequence=[
      ['open_refund',{bookingId:'AC-1001'}],['choose_refund',{reason:'change_of_plans',amount:null}],
      ['confirm_refund',{}],['open_support',{}],['send_to_support',{message:'Проверка'}]
    ];
    const session=run(desk(async input=>{
      const [name,args]=sequence.shift() || [];
      assert.ok(input.screen.actions?.includes(String(name)));
      const action=projection==='press'?{name:'press',args:{button:name,...args}}:{name,args};
      return {reply:'Proposed',action,continue:false};
    },built.design),mode=>browserDesk(mode,fallback));
    t.after(()=>session.close());
    let state=await session.start('headless');
    const {customerKey}=state;
    const ref=()=>({id:state.id,revision:state.revision});
    const step=async()=>{state=await session.request('turn',{...ref(),text:'Test'});};
    assert.equal(state.browser.path,'/screen/bookings?step=0');
    if(fallback)assert.equal(state.browser.provider,'Polyfill 0.2.2');
    t.diagnostic('Detected '+state.browser.provider);
    assert.ok(state.browser.jpeg.length>1000);
    await step();
    assert.equal(state.screen.scene,'refund');
    assert.deepEqual(state.browser.tools,projection==='press'?['press']:['choose_refund','back','dispute_fee']);
    await step();
    assert.equal(state.quote.amount,800);
    assert.doesNotMatch(JSON.stringify(state.schema),/confirm_refund/);
    state=await session.request('approve',{...ref(),quote:state.quote,customerKey});
    assert.match(JSON.stringify(state.schema),/confirm_refund/);
    if(process.env.LAB_SHOW_CHROME && projection==='scene'){
      const approved=state.quote.id;
      state=await session.request('mode',{...ref(),mode:'visible'});
      assert.equal(state.quote.id,approved);
      assert.equal(state.browser.mode,'visible');
    }
    await step();
    assert.equal(state.refunds.length,1);
    assert.equal(state.browser.path,'/screen/bookings?step=4');
    if(process.env.LAB_SHOW_CHROME && projection==='scene'){
      state=await session.request('mode',{...ref(),mode:'headless'});
      assert.equal(state.refunds.length,1);
    }
    await step();
    assert.equal(state.screen.scene,'support');
    await step();
    assert.equal(state.tickets[0].message,'Проверка');
    assert.equal(state.browser.path,'/screen/bookings?step=6');
    if(fallback)assert.equal(state.browser.provider,'Polyfill 0.2.2');
    assert.equal(JSON.stringify(state).includes(customerKey),false);
  });
}
