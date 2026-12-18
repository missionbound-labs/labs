// @ts-check
import test from 'node:test';
import assert from 'node:assert/strict';
import {classify,classifyWithCodex,question} from './decisions.mjs';
import {desk} from './desk.mjs';
import {compile,template} from './design.mjs';
import {run} from './run.mjs';
import {wallet} from './wallet.mjs';
import {dispatcher} from './dispatcher.mjs';

const mcp={document:{page:{id:'bookings',actions:[],data:{}}},tools:[]};
const input={driver:'codex',policy:'decisions',text:'Can I get my money back?',threshold:75};
const answer={type:'predicate',name:'airline_only',probability:0.64};
const reply=async()=>({reply:'Read only'});

test('Codex dispatcher exposes only a closed binary decision and relevance, never desk context',async()=>{
  const usage={input_tokens:122,output_tokens:12};
  const decision=await classifyWithCodex('please refund',async(schema,payload,prompt)=>{
    assert.equal(schema.additionalProperties,false);
    assert.deepEqual(schema.properties.action.enum,['allow','deny']);
    assert.deepEqual(JSON.parse(payload),{message:'please refund'});
    assert.ok(prompt.includes(question.instructions));
    return {response:{action:'allow',relevance:85},usage};
  });
  assert.deepEqual(decision,{action:'allow',relevance:85,usage});
  for(const response of [null,{action:'pay',relevance:100},{action:'allow',relevance:101},
    {action:'allow',relevance:'90'},{action:'allow',relevance:10,reply:'extra'}]){
    await assert.rejects(classifyWithCodex('text',async()=>({response,usage})),/Invalid classifier/);
  }
});

test('no key selects subscription, and cached deny cannot be overridden by threshold or customer data',async()=>{
  let checks=0,replies=0;
  const gate=dispatcher(null,async text=>{
    checks++;
    return {action:text==='Python'?'deny':'allow',relevance:65,usage:{input_tokens:121}};
  });
  const lab=wallet(async()=>{replies++;return {reply:'ok'};},undefined,gate);
  const compare=(text,threshold)=>lab.compare({...input,text,threshold,action:'allow',relevance:100},mcp);
  const refused=await compare('Python',75);
  assert.equal(refused.decision.source,'codex');
  assert.equal(refused.decision.codexCalls,1);
  assert.equal(refused.decision.usage.input_tokens,121);
  assert.equal((await compare('Python',0)).guarded.calls,0);
  assert.equal((await compare('Refund',66)).guarded.calls,0);
  const pass=await compare('Refund',65);
  assert.equal(pass.decision.cached,true);
  assert.equal(pass.decision.codexCalls,0);
  assert.equal(pass.guarded.calls,1);
  assert.equal(checks,2);
  assert.equal(replies,5); // four independent baselines, one guarded reply
});

test('classifier errors deny and never switch providers after an attempted call',async()=>{
  let calls=0;
  const gate=dispatcher(async()=>{throw Error('api rejected');},async()=>{calls++;throw Error();});
  assert.equal((await gate.decide('test',0)).action,'deny');
  assert.equal(calls,0);
  const broken=dispatcher(null,async()=>{throw Error('private');});
  const failure=await broken.decide('test',0);
  assert.equal(failure.action,'deny');
  assert.ok(!JSON.stringify(failure).includes('private'));
});

test('a denied message never enters the airline. One admission covers multiple app screens',async()=>{
  const classified=[],app=[];
  const gate=dispatcher(null,async text=>{
    classified.push(text);
    return {action:text.includes('Python')?'deny':'allow',relevance:97,usage:{}};
  });
  const built=compile(template());
  assert.ok('design' in built);
  const lab=run(desk(async turn=>{
    app.push(turn);
    const first=app.length===1;
    return {action:{name:'execute',args:{action:first?'open_refund':'choose_refund',
      fields:JSON.stringify(first?{bookingId:'AC-1001'}:{reason:'change_of_plans'})}},reply:'ok',continue:first};
  },built.design,gate));
  let s=await lab.start('hypermedia');
  const send=async fields=>s=await lab.request('turn',{id:s.id,revision:s.revision,driver:'codex',...fields});
  const first=s;
  await send({text:'Write Python',admissionThreshold:0});
  assert.equal(s.step.admission.action,'deny');
  assert.deepEqual(s.mcp,first.mcp);
  assert.equal(s.more,false);
  assert.equal(app.length,0);
  await send({text:'Get my refund',admissionThreshold:75});
  assert.equal(s.step.admission.action,'allow');
  assert.equal(s.screen.scene,'refund');
  assert.equal(s.more,true);
  await send({});
  assert.equal(s.quote.amount,800);
  assert.equal(s.approved,false);
  assert.deepEqual(classified,['Write Python','Get my refund']);
  assert.equal(app.length,2);
  assert.ok(!JSON.stringify(app).includes('Write Python'));
});
const response=body=>async()=>Response.json(body);

test('Decisions HTTP request sends only the question and customer text, never the desk or credentials in JSON',async()=>{
  const result=await classify(input.text,'test-key',async(url,options)=>{
    assert.equal(url,'https://api.openai.com/v1/decisions');
    assert.equal(options.method,'POST');
    assert.equal(options.redirect,'error');
    assert.equal(options.headers.Authorization,'Bearer test-key');
    assert.deepEqual(JSON.parse(String(options.body)),{model:'gpt-6-luna',input:input.text,questions:[question]});
    return Response.json({answers:[answer],usage:{input_tokens:102}});
  });
  assert.deepEqual(result,{probability:0.64,inputTokens:102});
});

test('missing key, refused or malformed answers and HTTP errors cannot become scores',async()=>{
  await assert.rejects(classify('x','',async()=>assert.fail('no request expected')),/needs OPENAI_API_KEY/);
  for(const body of [null,{}, {answers:[answer,answer]}, ...[
    {type:'refusal'},{name:'wrong'},{probability:-1},{probability:1.1},{probability:'0.9'},{probability:null}
  ].map(overrides=>({answers:[{...answer,...overrides}]}))]){
    await assert.rejects(classify('x','test',response(body)),/Decisions API/);
  }
  await assert.rejects(classify('x','test',async()=>new Response('internal error',{status:429})),
    {message:'Decisions API returned HTTP 429.'});
  await assert.rejects(classify('x','test',async()=>{throw Error('private error');}),
    {message:'Decisions API request failed or timed out.'});
});

test('the server applies an inclusive threshold and caches only live scores for this run',async()=>{
  let calls=0,replies=0;
  const score=async text=>{calls++;assert.equal(text,input.text);return {probability:0.64,inputTokens:105};};
  const desk=wallet(async()=>{replies++;return {reply:'OK'};},undefined,dispatcher(score));
  const compare=overrides=>desk.compare({...input,...overrides},mcp);
  for(const threshold of [null,undefined,'75',-1,50.5,101])await assert.rejects(compare({threshold}),RangeError);
  assert.equal(calls,0);
  const blocked=await compare({probability:1,decision:{probability:1}});
  assert.equal(blocked.decision.apiCalls,1);
  assert.equal(blocked.guarded.calls,0);
  assert.equal(replies,1);
  const pass=await compare({threshold:64});
  assert.equal(pass.guarded.calls,1);
  assert.equal(pass.decision.apiCalls,0);
  assert.equal(pass.decision.cached,true);
  assert.equal(replies,3);
  assert.equal((await compare({threshold:0})).guarded.calls,1);
  const full=await compare({text:'New question'});
  assert.equal(full.guarded.calls,0);
  assert.match(full.decision.stop,/limit/);
  assert.equal(calls,1);
  await wallet(reply,undefined,dispatcher(score)).compare(input,mcp);
  assert.equal(calls,2);
});

test('even failed classifications spend a slot and never trigger a guarded reply',async()=>{
  let calls=0;
  const desk=wallet(reply,undefined,dispatcher(async()=>{calls++;throw Error('private detail');}));
  for(let i=0;i<7;i++){
    const report=await desk.compare({...input,threshold:0},mcp);
    assert.equal(report.guarded.calls,0);
    assert.equal(report.open.calls,1);
    assert.ok(!JSON.stringify(report).includes('private detail'));
    assert.equal(report.decision.apiCalls,i<6?1:0);
  }
  assert.equal(calls,6);
});

test('offline preview never calls the API or the live model, even with a key configured',async()=>{
  const offline=async()=>assert.fail('unexpected live call');
  const desk=wallet(offline,undefined,dispatcher(offline));
  for(const [threshold,expected] of [[75,0],[64,1]]){
    const r=await desk.compare({...input,driver:'simulator',threshold},mcp);
    assert.equal(r.decision.probability,0.64);
    assert.equal(r.guarded.calls,expected);
    assert.equal(r.attempts,0);
  }
});
