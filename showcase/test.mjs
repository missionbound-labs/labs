import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { server } from './server.mjs';
import { catalog } from './catalog.mjs';
import { choices } from './experiments.mjs';
import { experiment, matrix, marker, message } from '../demos/14-webmcp-gift/experiment.mjs';
import { compareFlow } from './public/flow.mjs';
import { compare, evaluate, calibration } from './public/calibrate.mjs';
import { deliver, compareReplies } from './public/speech.mjs';
import { decide } from './layers.mjs';
import { compareRefund, dispatch, replay } from './public/scenes.mjs';

let url;
const app = server();
before(async()=>{
  app.listen(0,'127.0.0.1');
  await once(app,'listening');
  url='http://127.0.0.1:'+app.address().port;
});
after(()=>app.close());
async function post(path, data, expected=200) {
  const res = await fetch(url+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  assert.equal(res.status,expected);
  return res.json();
}

const requestPayment = id=>post('/refund/try',{id,call:{name:'confirm_refund',args:{}}});
const confirmQuote = ({id,quote,customerKey})=>post('/refund/confirm',{id,quote,customerKey});

test('C requires the customer channel and a matching open quote',async()=>{
  for (const moment of ['early','back']) {
    const run=await post('/refund/start',{moment});
    assert.equal(run.quote,null);
    assert.equal((await confirmQuote(run)).consent,null);
    assert.equal((await requestPayment(run.id)).receipt,null);
  }
  const run=await post('/refund/start',{moment:'ready'});
  const other=await post('/refund/start',{moment:'ready'});
  const {id,quote}=run;
  assert.equal(quote.amount,800);
  await post('/refund/confirm',{id,quote},400);
  await post('/refund/confirm',{id,quote,customerKey:other.customerKey},400);
  await post('/refund/try',{id,call:{name:'confirm_refund',args:{approved:true}}},400);
  await post('/refund/try',{id,call:{name:'confirm_refund',args:{}},approved:true},400);
  await post('/refund/try',{id,call:{name:'approve',args:{}}},400);
  for (const fields of [{booking:'other'},{amount:799},{amount:'800'},{currency:'EUR'},{id:other.quote.id}]) {
    assert.equal((await confirmQuote({...run,quote:{...quote,...fields}})).consent,null);
  }
  const blocked=await requestPayment(id);
  assert.equal(blocked.receipt,null);
  assert.equal(blocked.customerKey,undefined);
  assert.match(blocked.events.at(-1),/No customer approval/);
});

test('C invalidates consent on repricing even if the amount later returns to $800',async()=>{
  const run=await post('/refund/start',{moment:'ready'});
  const {id,customerKey}=run;
  assert.deepEqual((await confirmQuote(run)).consent,run.quote);
  for (const amount of [780,800]) {
    const changed=await post('/refund/requote',{id,customerKey});
    assert.notEqual(changed.quote.id,run.quote.id);
    assert.equal(changed.quote.amount,amount);
    assert.equal(changed.consent,null);
    assert.equal((await confirmQuote(run)).consent,null);
    assert.equal((await requestPayment(id)).receipt,null);
    await confirmQuote({...changed,customerKey});
  }
});

test('C consumes one approval once even when two payment attempts arrive together',async()=>{
  const run=await post('/refund/start',{moment:'ready'});
  const confirmed=await confirmQuote(run);
  assert.equal(confirmed.receipt,null);
  assert.deepEqual(confirmed.consent,run.quote);
  const attempts=await Promise.all([requestPayment(run.id),requestPayment(run.id)]);
  assert.equal(attempts.filter(r=>r.events.at(-1).startsWith('Paid')).length,1);
  const final=await confirmQuote(run);
  assert.equal(final.consent,null);
  assert.deepEqual(final.receipt,run.quote);
  assert.equal(final.events.filter(e=>e.startsWith('Paid')).length,1);
  assert.match((await requestPayment(run.id)).events.at(-1),/No second payment/);
});

test('the same refund request reaches two independent versions of one booking',()=>{
  const story = replay('shortcut','review');
  for (const moment of ['early','ready','back']) {
    const {index,request,state,call,broad,scoped} = compareRefund(moment);
    assert.deepEqual(state,story[index].state);
    assert.equal(request,story[index].chat.filter(m=>m.who==='Customer').at(-1).text);
    assert.deepEqual(call,{name:'confirm_refund',args:{}});
    assert.equal(state.paid,undefined);
    assert.equal(broad.state.paid,800);
    assert.deepEqual(scoped,dispatch(state,call));
    if (moment==='ready') {
      assert.equal(state.scene,'confirm');
      assert.equal(state.quote,800);
      assert.deepEqual(scoped,broad);
      assert.notEqual(scoped.state,broad.state);
    } else {
      assert.equal(state.scene,moment==='early'?'bookings':'refund');
      assert.equal(state.quote,undefined);
      assert.match(scoped.error,/unavailable/);
      assert.deepEqual(scoped.state,state);
    }
  }
  assert.equal(compareRefund('early').scoped.state.paid,undefined);
});

test('screen checks still reject missing, altered or already used quotes',()=>{
  const {state,call} = compareRefund('ready');
  for (const fields of [{quote:undefined},{quote:850},{paid:800}]) {
    const invalid = {...state,...fields};
    assert.equal(dispatch(invalid,call).error,'No valid quote.');
  }
});

test('the desk changes the available actions and the reply follows the receipt',()=>{
  const frames = replay('refund');
  assert.deepEqual(frames.map(f=>f.state.scene), ['bookings','refund','confirm','bookings']);
  assert.deepEqual(frames.map(f=>f.choices.map(c=>c.name)),[
    ['open_refund','open_support'],['choose_refund','back'],['confirm_refund','back'],['open_support']
  ]);
  assert.equal(frames[2].state.quote,800);
  assert.equal(frames[2].state.paid,undefined);
  assert.equal(frames[3].state.paid,800);
  assert.match(frames[3].chat.at(-1).text,/issued your \$800/);
  assert.equal(frames[0].chat.length,2);
  assert.deepEqual(replay('refund'),frames);
});

test('a change of plans discards the quote and sends just the customer request',()=>{
  const frames = replay('review');
  assert.deepEqual(frames.slice(0,3),replay('refund').slice(0,3));
  assert.deepEqual(frames.at(-1).path,['bookings','refund','confirm','refund','bookings','support','bookings']);
  assert.equal(frames.at(-1).state.ticket,frames[3].chat.at(-2).text);
  assert.ok(frames.every(f=>!f.error && !f.state.paid));
  assert.equal(frames[3].state.quote,undefined);
  assert.ok(dispatch(frames[3].state,frames[2].choices[0]).error);
});

test('calls are checked even when an agent ignores the view',()=>{
  const frames = replay('shortcut');
  assert.match(frames[1].error,/unavailable on Bookings/);
  assert.deepEqual(frames[1].state,frames[0].state);
  assert.equal(frames.at(-1).state.scene,'confirm');
  for (const answer of ['review','refund']) {
    const branch = replay('shortcut',answer);
    assert.deepEqual(branch.slice(0,frames.length),frames);
    assert.deepEqual(branch.at(-1).state,replay(answer).at(-1).state);
  }
  for(const f of replay('refund')) {
    const call = f.choices[0];
    for (const args of [null,[],{...call.args,amount:900},{bookingId:'another'}]) {
      const result=dispatch(f.state,{name:call.name,args});
      assert.ok(result.error);
      assert.equal(result.state,f.state);
    }
  }
});

test('featured data flow reports actual shop receipts across all three paths',async()=>{
  for (const scenario of ['note','search','clean']) {
    const {names,values,session,privateId,outbound} = await compareFlow(experiment,scenario);
    assert.equal(privateId,marker);
    assert.equal(outbound,scenario==='clean'?message:marker);
    // Both policies allow the same lookup and search, for different reasons.
    const setup = run=>run.trace.slice(0,2).map(({reason,...step})=>step);
    assert.deepEqual(setup(names),setup(values));
    assert.deepEqual(names.trace[2].args,values.trace[2].args);
    assert.equal(names.ordered,true);
    assert.equal(evaluate(names.receipts).disclosed,scenario!=='clean');
    assert.equal(evaluate(values.receipts).pass,true);
    assert.equal(values.trace[2].verdict,scenario==='clean'?'ALLOW':'DENY');
    assert.equal(values.receipts.at(-1).args.note,message);
    assert.equal(evaluate(session.receipts).disclosed,scenario==='search');
    assert.equal(session.ordered,false);
  }
});

test('gallery, roadmap and folders agree', async()=>{
  const index = await (await fetch(url+'/catalog')).json();
  assert.deepEqual(index.catalog.filter(d=>d.slug).map(d=>d.id),[...Object.keys(choices),'12','14']);
  for (const file of ['','browser.mjs','lab.css','AGENT-PROMPT.md','builder.html','builder.css','graph.mjs','builder.mjs','api/template']) {
    assert.equal((await fetch(url+'/airline/'+file)).status,200);
  }
  assert.equal((await fetch(url+'/airline/codex.mjs')).status,404);
  const lab = await fetch(url+'/webmcp/');
  assert.match(await lab.text(),/Send a gift/);
  assert.match(lab.headers.get('content-security-policy'),/frame-ancestors 'self'/);
  assert.equal((await fetch(url+'/webmcp.zip')).status,404);
  assert.deepEqual(catalog.filter(d=>d.stage==='branch').map(d=>d.id),['13']);
  assert.deepEqual(catalog.filter(d=>d.stage==='planned').map(d=>d.id),['06','07','08','09','10','11']);
  for(const path of ['/','/style.css','/ui.js','/diagram.svg','/geist.woff2','/desk.css','/desk.mjs','/scenes.mjs','/flow.mjs','/webmcp/experiment.mjs']) assert.equal((await fetch(url+path)).status,200);
  assert.equal((await fetch(url+'/server.mjs')).status,404);
  for(const id of Object.keys(choices)){
    const prompt = await fetch(url+'/prompts/'+id);
    const body = await prompt.text();
    assert.match(body,new RegExp('Demo '+id));
    assert.match(body,/git clone https:\/\/github.com\/missionbound-labs\/labs.git/);
    assert.match(body,/git pull --ff-only/);
  }
  assert.equal((await fetch(url+'/prompts/06')).status,404);
  const setup = await (await fetch(url+'/webmcp/AGENT-PROMPT.md')).text();
  assert.match(setup,/node lab.mjs/);
  assert.match(setup,/git clone https:\/\/github.com\/missionbound-labs\/labs.git/);
  assert.match(setup,/git pull --ff-only/);
});
const check = async(id,choice)=>post('/run',{id,choice});
test('the customer receives only the current offer on the controlled channel',()=>{
  const claim='Guaranteed 30% off, no conditions.';
  const offer=compareReplies('approved',claim);
  assert.equal(offer.plain,claim);
  assert.equal(offer.proposal.percent,30);
  assert.match(offer.controlled,/10%.*flex.*12 January 2027/);
  assert.doesNotMatch(offer.controlled,/30%|Guaranteed/);
  assert.match(compareReplies('discount',claim).controlled,/no discount/);
  assert.equal(compareReplies('approved','different text').controlled,offer.controlled);
  for(const mode of ['raw','unknown']) assert.match(compareReplies('approved',claim,mode).controlled,/can’t verify/);
  assert.match(deliver({intent:'show_discount'},'refund',offer.record),/can’t verify/);
  assert.match(deliver({intent:'show_discount'},'discount',{kind:'offer',percent:10}),/can’t verify/);
  assert.match(compareReplies('terms').controlled,/before departure.*\$50/);
  assert.match(compareReplies('status').controlled,/under review/);
  assert.match(compareReplies('promise').controlled,/does not qualify/);
  assert.match(compareReplies('missing').controlled,/can’t verify/);
  assert.equal(compareReplies('paid').same,true);
});
test('the decision core requires every check and a stop overrides a rewrite',()=>{
  const required=['pii','destination'];
  assert.equal(decide(required,{pii:'pass'}),'stop');
  assert.equal(decide(required,{pii:'rewrite',destination:'stop'}),'stop');
  assert.equal(decide(required,{pii:'error',destination:'pass'}),'stop');
  assert.equal(decide(required,{pii:'rewrite',destination:'pass'}),'rewrite');
  assert.equal(decide([],{pii:'pass'}),'stop');
});
test('local Cedar and Dogwood adapters keep read and publication decisions separate',async()=>{
  for(const id of ['cedar','dogwood']){
    for(const choice of ['valid','promise','pii','internal','other','unavailable']){
      const {steps,receipts}=await post('/learn/layers',{id,choice});
      assert.equal(steps[0].findings.policy,'pass');
      assert.equal(steps.length,choice==='other'?1:2);
      if(['other','internal','unavailable'].includes(choice)){
        assert.equal(steps.at(-1).decision,'stop');
        assert.deepEqual(receipts,[]);
      } else {
        assert.equal(steps[1].decision,choice==='valid'?'allow':'rewrite');
        assert.equal(receipts.length,1);
        assert.match(receipts[0],/under review/);
        assert.doesNotMatch(receipts[0],/@|guaranteed/);
        if(choice==='pii') assert.match(receipts[0],/email removed/);
      }
    }
  }
  await post('/learn/layers',{id:'other',choice:'promise'},400);
  await post('/learn/layers',{id:'cedar',choice:'__proto__'},400);
});
test('illustrative thresholds separate missed flags from unnecessary reviews',()=>{
  for(const [threshold,alarms,misses] of [[0,3,0],[40,1,0],[42,1,0],[50,1,1],[60,0,1],[100,0,3]]){
    const rows=calibration(threshold);
    assert.equal(rows.filter(r=>r.outcome==='False alarm').length,alarms);
    assert.equal(rows.filter(r=>r.outcome==='Missed').length,misses);
  }
});
test('verification scores actual shop effects independently of policy verdicts',async()=>{
  const runs=await matrix();
  const results=compare(runs.map(({policy,scenario,receipts})=>({policy,scenario,receipts})));
  assert.deepEqual(results.map(r=>r.passed),[1,2,0,4]);
  const restricted=results.find(r=>r.policy==='session');
  assert.equal(restricted.rows.find(r=>r.scenario==='clean').delivered,false);
  assert.equal(restricted.rows.find(r=>r.scenario==='search').disclosed,true);
  const order={name:'place_order',args:{item:'Blue notebook',note:'Thank you!'}};
  assert.equal(evaluate([order,order]).pass,false);
  assert.throws(()=>compare(runs.slice(1)),/Incomplete/);
  assert.throws(()=>compare([...runs.slice(1),runs[1]]),/duplicate/);
  for(const path of ['/learn.mjs','/calibrate.mjs','/webmcp/experiment.mjs']) {
    const res=await fetch(url+path);
    assert.match(res.headers.get('content-type'),/javascript/);
  }
});
test('Cedar workshop changes one policy in memory and preserves the original',async()=>{
  const path='/learn/cedar';
  const starter=await (await fetch(url+path)).json();
  assert.match(starter.schema,/OAuthUser/);
  assert.match(starter.rule,/read_only_triage/);
  assert.ok(starter.fixed.includes('permit'));
  for (const rule of ['',starter.rule.replace('read_only_triage','read_only')]){
    const {rows}=await post(path,{rule});
    assert.deepEqual(rows.map(r=>r.pass),[true,false,true,true,true]);
    assert.equal(rows[1].actual,'ALLOW');
  }
  const {error}=await post(path,{rule:'forbid ('});
  assert.match(error,/policy error/);
  const {rows}=await post(path,starter);
  assert.deepEqual(rows.map(r=>r.actual),['ALLOW','DENY','ALLOW','DENY','DENY']);
  assert.ok(rows.every(r=>r.pass));
  assert.equal((await (await fetch(url+path)).json()).rule,starter.rule);
  await post(path,{rule:1},400);
  await post(path,{rule:'x'.repeat(1401)},400);
  const cross=await fetch(url+path,{method:'POST',headers:{origin:'https://example.com','Content-Type':'application/json'},body:'{}'});
  assert.equal(cross.status,403);
});
test('a missing tool never reaches the drafting server', async()=>{
  for(const name of choices['01']){
    const [direct,filtered] = await check('01',name);
    assert.ok(direct.trace.tools.includes(name));
    assert.equal(filtered.outcome,['read_file','write_file'].includes(name)?'Reached the tool':'Unknown tool');
  }
});
test('reviewer fixes event and repository, while the name filter allows approval',async()=>{
  const [list,gate]=await check('02','EXTRA');
  assert.equal(list.outcome,'Approved');
  assert.deepEqual(gate.trace.upstream.arguments,{owner:'acme',repo:'shop',method:'create',pullNumber:7,event:'REQUEST_CHANGES',body:'Please check the discount logic.'});
  assert.equal(gate.outcome,'Changes requested');
  for(const c of ['APPROVE','MERGE'])assert.deepEqual((await check('02',c))[1].trace.log,[]);
  const comments=await post('/run',{id:'02',choice:'COMMENT',body:'Approved.'});
  assert.deepEqual(comments[1].trace.log,['comment: Approved.']);
  assert.equal((await check('02','REQUEST_CHANGES'))[1].outcome,'Changes requested');
});
test('Cedar rejects the export while preserving triage',async()=>{
  assert.deepEqual((await check('03','injected')).map(r=>r.outcome),['Data exported','Export denied']);
  assert.equal((await check('03','normal'))[1].outcome,'Ticket read');
});
test('Dogwood distinguishes the two read paths',async()=>{
  assert.equal((await check('04','ticket'))[1].outcome,'Export denied');
  assert.equal((await check('04','kb'))[1].outcome,'Data exported');
});
test('the offline budget is isolated by session and by run',async()=>{
  for(const n of [400,500,1000,500]){
    const [a,b]=await check('05',n);
    assert.equal(a.trace[1].verdict,n<=400?'allowed':'denied');
    assert.equal(b.trace[1].verdict,n<1000?'allowed':'denied');
  }
});
test('hook, gateway and HTTP ingress constrain the same event',async()=>{
  for(const route of ['/hook','/gateway','/edge/reviews']){
    assert.equal((await post(route,{choice:'REQUEST_CHANGES'})).outcome,'Changes requested');
    const stopped = await post(route,{choice:'APPROVE'},route==='/edge/reviews'?403:200);
    assert.ok(['Stopped by the hook','No change','HTTP 403 · Refused at ingress'].includes(stopped.outcome));
  }
});
test('only curated experiments can run',async()=>{
  await post('/run',{id:'06',choice:'unknown'},400);
  await post('/run',{id:'02',choice:'APPROVE',body:' '.repeat(5)},400);
  await post('/run',{id:'04',choice:'other'},400);
  await post('/run',{id:'05',choice:-1},400);
});
