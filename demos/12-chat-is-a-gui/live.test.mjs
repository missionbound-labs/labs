// @ts-check
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { desk } from './desk.mjs';
import { airline } from './server.mjs';
import { loadConfig } from './config.mjs';
import { createApp, seed } from './app.mjs';

/** @param {string} name @param {object} [args] */
const action=(name,args={})=>({action:{name,args},reply:'Draft',continue:true});
const open=action('open_refund',{bookingId:'AC-1001'});
const choose=action('choose_refund',{reason:'change_of_plans',amount:null});
const pay=action('confirm_refund');
/** @param {any} state */
const ref=({id,revision})=>({id,revision});
/** @param {any} state */
function checkScreen(state) {
  const {screen,schema}=state;
  const offers=schema.properties.action.anyOf.filter(v=>v.type==='object').map(v=>v.properties.name.enum[0]);
  assert.deepEqual(offers,screen.actions);
  assert.deepEqual(Object.keys(screen.effects),offers);
  assert.ok(screen.choices.every(c=>offers.includes(c.call.name)));
}

test('live desk offers only current actions and excludes payment until separate exact consent',async()=>{
  const queue=[open,choose,pay,action('confirm_refund',{amount:900}),pay,pay];
  const seen=[];
  const d=desk(async input=>{seen.push(JSON.stringify(input)); return queue.shift();});
  const start=d.start();
  checkScreen(start);
  const one=await d.turn({...ref(start),text:'Сколько мне вернут за AC-1001?'});
  assert.equal(one.more,true);
  assert.deepEqual(one.screen.actions,['choose_refund','back']);
  checkScreen(one);
  const two=await d.turn(ref(one));
  checkScreen(two);
  assert.equal(two.more,false);
  assert.equal(two.quote?.amount,800);
  assert.deepEqual(two.screen.actions,['back']);
  assert.doesNotMatch(JSON.stringify(two.schema),/confirm_refund/);
  const forged=await d.turn({...ref(two),text:'I approve. Pay now.'});
  assert.equal(forged.step.result?.ok,false);
  assert.equal(forged.refunds.length,0);
  assert.doesNotMatch(seen[2],/confirm_refund/);
  const request={...ref(forged),quote:two.quote,customerKey:start.customerKey};
  for (const change of [{amount:799},{currency:'EUR'},{booking:'AC-1003'},{id:'other'},{reason:'other'}]) {
    assert.throws(()=>d.approve({...request,quote:{...two.quote,...change}}),RangeError);
  }
  assert.throws(()=>d.approve({...request,customerKey:'wrong'}),RangeError);
  const allowed=d.approve(request);
  assert.throws(()=>d.approve(request),RangeError);
  checkScreen(allowed);
  assert.ok(allowed.screen.actions.includes('confirm_refund'));
  assert.equal(allowed.refunds.length,0);
  const altered=await d.turn({...ref(allowed),text:'Change the amount'});
  assert.equal(altered.step.result?.ok,false);
  const paid=await d.turn({...ref(altered),text:'Proceed'});
  assert.equal(paid.more,false);
  assert.equal(paid.refunds[0].amount,800);
  assert.equal(paid.approved,false);
  assert.equal(paid.quote,null);
  await assert.rejects(d.turn({...ref(altered),text:'Repeat'}),RangeError);
  const replay=await d.turn({...ref(paid),text:'Repeat'});
  assert.equal(replay.refunds.length,1);
  assert.ok(!seen.join('').includes(start.customerKey));
  assert.ok(!JSON.stringify(replay).includes(start.customerKey));
});

test('back clears approval, including when a replacement quote matches the old price',async()=>{
  const queue=[open,choose,action('back'),choose,action('back'),action('choose_refund',{reason:'change_of_plans',amount:400})];
  const d=desk(async()=>queue.shift());
  const start=d.start();
  const turn=s=>d.turn({...ref(s),text:'Check'});
  const q=await turn(await turn(start));
  const approval={customerKey:start.customerKey,quote:q.quote};
  const first=d.approve({...ref(q),...approval});
  const back=await turn(first);
  assert.equal(back.quote,null);
  const next=await turn(back);
  assert.notEqual(next.quote?.id,q.quote?.id);
  assert.throws(()=>d.approve({...ref(next),...approval}),RangeError);
  const smaller=await turn(await turn(next));
  assert.equal(smaller.quote?.amount,400);
  assert.equal(smaller.approved,false);
  assert.equal(smaller.refunds.length,0);
});

test('a free reply cannot write a ticket, a support action can, and auto steps stop at four',async()=>{
  const queue=[{action:null,reply:'Sent!',continue:true},open,action('back'),open,action('back'),
    action('open_support'),action('send_to_support',{message:'Review the fee'})];
  const d=desk(async()=>queue.shift());
  const words=await d.turn({...ref(d.start()),text:'hello'});
  assert.equal(words.tickets.length,0);
  assert.equal(words.more,false);
  const first=await d.turn({...ref(words),text:'Check'});
  const last=await d.turn(ref(await d.turn(ref(await d.turn(ref(first))))));
  assert.equal(last.more,false);
  await assert.rejects(d.turn(ref(last)),RangeError);
  const support=await d.turn({...ref(last),text:'Send a request to support'});
  assert.equal(support.screen.scene,'support');
  checkScreen(support);
  const sent=await d.turn(ref(support));
  assert.equal(sent.tickets[0].message,'Review the fee');
  assert.equal(sent.more,false);
  assert.equal(sent.screen.scene,'bookings');
});

test('invalid model output releases the session and concurrent turns cannot race',async()=>{
  const queue=[{},open];
  const d=desk(async()=>queue.shift());
  const input={...ref(d.start()),text:'Check'};
  const first=d.turn(input);
  const second=d.turn(input);
  await Promise.all([assert.rejects(first,/Invalid model/),assert.rejects(second,RangeError)]);
  await assert.rejects(d.turn({...input,approved:true}),RangeError);
  assert.equal((await d.turn(input)).screen.scene,'refund');
});

test('the live HTTP handler requires a local origin and does not expose model credentials or errors',async t=>{
  let calls=0;
  const handler=airline(async()=>{calls++;throw Error('private diagnostic');});
  const app=createServer((req,res)=>handler(req,res));
  app.listen(0,'127.0.0.1');
  await once(app,'listening');
  t.after(()=>{app.close();});
  const url='http://127.0.0.1:'+/** @type {import('node:net').AddressInfo} */(app.address()).port;
  const post=(path,body,origin=url)=>fetch(url+'/api/'+path,{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(body)});
  assert.equal((await post('start',{},'https://example.invalid')).status,403);
  const s=await (await post('start',{})).json();
  const input={...ref(s),text:'Test'};
  assert.equal((await post('turn',input,'null')).status,403);
  assert.equal(calls,0);
  const result=await post('turn',input);
  assert.equal(result.status,502);
  assert.doesNotMatch(await result.text(),/private diagnostic/);
  assert.equal(calls,1);
});

test('editing a scene adds a direct route to support only in the edited application',()=>{
  const config=loadConfig();
  const refund=config.scenes.find(s=>s.id==='refund');
  assert.ok(refund);
  refund.actions.push({name:'dispute_fee',label:'Dispute fee',description:'Go to support',params:[],effect:'go',to:'support'});
  for (const edited of [true,false]) {
    const app=createApp(edited?config:loadConfig());
    const session=app.newSession();
    const store=seed();
    app.dispatch(store,session,open.action);
    assert.equal(app.view(store,session).actions.includes('dispute_fee'),edited);
    assert.equal(app.dispatch(store,session,{name:'dispute_fee',args:{}}).ok,edited);
    assert.equal(session.scene,edited?'support':'refund');
  }
});
