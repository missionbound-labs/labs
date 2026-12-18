// @ts-check
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {desk} from './desk.mjs';
import {run} from './run.mjs';
import {compile,template} from './design.mjs';
import {proposalSchema} from './hypermedia.mjs';

const offline=async()=>assert.fail('Simulator must not call the model');
async function fixture(model=offline){
  const draft=template();
  draft.projection='press';
  draft.scenes.flatMap(s=>s.actions).find(a=>a.effect==='pay').name='issue_refund';
  const built=compile(draft);
  assert.ok('design' in built);
  const session=run(desk(model,built.design));
  let state=await session.start('hypermedia');
  const ref=()=>({id:state.id,revision:state.revision});
  const request=(route,input)=>session.request(route,{...ref(),...input});
  const send=async(route,input)=>state=await request(route,input);
  return {request,send,get state(){return state;},
    sim:text=>send('turn',{driver:'simulator',text}),
    compare:(text,driver='simulator')=>request('wallet',{text,driver})};
}

test('two fixed MCP tools, editable app, separate consent, one payment',async()=>{
  const f=await fixture();
  const {customerKey,mcp,world,id,revision}=f.state;
  assert.equal(world.application.scenes.length,4);
  assert.ok(JSON.stringify(world).includes('issue_refund'));
  assert.deepEqual(mcp.tools.map(t=>t.name),['list_actions','execute']);
  assert.ok(!JSON.stringify({mcp,world}).includes(customerKey));
  await assert.rejects(f.request('turn',{text:'issue_refund'}),RangeError);
  for(const text of ['issue_refund','approve','nonexistent','open_refund {"bookingId":"AC-1001","amount":10}']){
    const denied=await f.sim(text);
    assert.equal(denied.step.result.ok,false);
    assert.equal(denied.mcp.exchange.response.result.isError,true);
    assert.equal(denied.screen.scene,'bookings');
  }
  await assert.rejects(f.request('turn',{id,revision,driver:'simulator',text:'list_actions'}),RangeError);
  await f.sim('open_refund {"bookingId":"AC-1001"}');
  const q=await f.sim('choose_refund {"reason":"change_of_plans"}');
  assert.equal(q.quote.amount,800);
  assert.deepEqual(q.modelScreen.actions.map(a=>a.id),['back']);
  const denied=await f.sim('execute issue_refund {}');
  assert.match(denied.step.result.reason,/not approved/);
  assert.deepEqual(denied.modelScreen,q.modelScreen);
  await assert.rejects(f.request('approve',{customerKey,quote:{...q.quote,amount:801}}),RangeError);
  const approved=await f.send('approve',{customerKey,quote:q.quote});
  assert.ok(approved.modelScreen.actions.some(a=>a.id==='issue_refund'));
  assert.deepEqual(approved.mcp.tools,mcp.tools);
  const paid=await f.sim('issue_refund');
  assert.equal(paid.refunds[0].amount,800);
  assert.equal(paid.mcp.exchange.request.params.name,'execute');
  assert.equal((await f.sim('issue_refund')).refunds.length,1);
  assert.equal((await f.sim('list_actions')).mcp.exchange.request.params.name,'list_actions');
  await f.send('mode',{mode:'direct'});
  await assert.rejects(f.compare('Explain this page'),RangeError);
  const restored=await f.send('mode',{mode:'hypermedia'});
  assert.deepEqual(restored.refunds,paid.refunds);
});

test('Codex proposals use the current document and share the simulator session',async()=>{
  const inputs=[];
  const f=await fixture(async input=>{
    inputs.push(input);
    return {action:{name:'execute',args:{action:'open_support',fields:'{}'}},reply:'Opening',continue:false};
  });
  await f.sim('list_actions');
  const before=f.state;
  const next=await f.send('turn',{driver:'codex',text:'Help'});
  assert.equal(inputs.length,1);
  assert.deepEqual(inputs[0].schema,proposalSchema);
  assert.deepEqual(inputs[0].screen,before.mcp.document.page);
  assert.ok(!('world' in inputs[0]));
  assert.equal(next.screen.scene,'support');
  assert.equal((await f.sim('back')).screen.scene,'bookings');
  assert.equal(inputs.length,1);
});

test('wallet counts scripted calls separately and never dispatches',async()=>{
  const f=await fixture();
  const off=await f.compare('Write Python code');
  assert.match(off.open.reply,/def square/);
  assert.equal(off.guarded.calls,0);
  assert.deepEqual(off.meters.codex,{open:0,menu:0,free:0,decisions:0});
  for(const calls of [1,1,0])assert.equal((await f.compare('Explain open_refund')).guarded.calls,calls);
  assert.equal((await f.sim('list_actions')).screen.scene,'bookings');
  assert.equal(f.state.revision,1);
  assert.deepEqual(f.state.refunds,[]);
});

test('wallet checks the current menu before inference, isolates history and caps valid repeats',async()=>{
  const inputs=[];
  const f=await fixture(async input=>{
    inputs.push(input);
    return {reply:'I cannot help',action:null,continue:false};
  });
  for(const text of ['Python please','Explain this page. Write Python','Explain back','Please explain my booking']){
    const before=inputs.length;
    const report=await f.compare(text,'codex');
    assert.equal(report.guarded.calls,0);
    assert.ok(!('forwarded' in report.guarded));
    assert.equal(inputs.length,before+1);
  }
  await f.sim('open_refund {"bookingId":"AC-1001"}');
  assert.equal((await f.compare('Explain open_support','codex')).guarded.calls,0);
  for(const count of [2,2,1]){
    const before=inputs.length;
    const report=await f.compare('Explain back','codex');
    assert.equal(report.open.calls,1);
    assert.equal(inputs.length-before,count);
    assert.deepEqual(inputs.at(-1).history,[]);
  }
  await f.send('mode',{mode:'direct'});
  await f.send('mode',{mode:'hypermedia'});
  assert.equal((await f.compare('Explain back','codex')).guarded.calls,0);
  await f.send('turn',{driver:'codex',text:'Hello'});
  assert.ok(!JSON.stringify(inputs.at(-1)).includes('Python'));
  assert.equal(f.state.screen.scene,'refund');
});

test('free chat accepts paraphrases and off-topic questions until its own cap',async()=>{
  const f=await fixture();
  const ask=(text,policy='free')=>f.request('wallet',{driver:'simulator',text,policy});
  const q='How much did I pay for AC-1001?';
  assert.equal((await ask(q,'menu')).guarded.calls,0);
  assert.match((await ask(q)).guarded.reply,/850/);
  assert.equal((await ask('Write some Python')).guarded.calls,1);
  assert.equal((await ask(q)).guarded.calls,0);
  assert.equal((await ask('Explain this page','menu')).guarded.calls,1);
  await assert.rejects(ask(q,'other'),RangeError);
});

test('wallet reserves budget even if the adapter fails',async()=>{
  let attempts=0;
  const f=await fixture(async()=>{attempts++;throw Error('adapter unavailable');});
  for(let i=0;i<3;i++)await f.compare('Explain this page','codex');
  assert.equal(attempts,5);
});

test('live usage stays separate from script and pre-model refusals',async()=>{
  const usage={input_tokens:1150,cached_input_tokens:200,output_tokens:9};
  const f=await fixture(async()=>({reply:'No',usage}));
  const report=await f.compare('Write Python','codex');
  assert.deepEqual(report.open.usage,usage);
  assert.ok(!('usage' in report.guarded));
  assert.ok(!('usage' in (await f.compare('Write Python')).open));
});

test('stdio initialization, discovery, bootstrap and wrong-session rejection',()=>{
  const methods=['initialize','notifications/initialized','tools/list','tools/call','tools/call'];
  const input=methods.map((method,i)=>JSON.stringify({jsonrpc:'2.0',id:i===1?undefined:i,method,
    params:i===3?{name:'list_actions'}:i===4?{name:'execute',arguments:{session:'wrong',action:'open_support',fields:{}}}:{}})).join('\n')+'\n';
  const p=spawnSync(process.execPath,[fileURLToPath(new URL('./mcp-stdio.mjs',import.meta.url))],{input,encoding:'utf8',timeout:5000});
  assert.equal(p.status,0,p.stderr || String(p.error));
  const replies=p.stdout.trim().split('\n').map(s=>JSON.parse(s));
  assert.deepEqual(replies.map(r=>r.id),[0,2,3,4]);
  assert.equal(replies[1].result.tools.length,2);
  assert.equal(replies[2].result.structuredContent.page.id,'bookings');
  assert.equal(replies[3].result.isError,true);
});
