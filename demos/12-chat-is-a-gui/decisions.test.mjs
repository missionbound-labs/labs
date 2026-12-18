// @ts-check
import test from 'node:test';
import assert from 'node:assert/strict';
import {classify,question} from './decisions.mjs';
import {wallet} from './wallet.mjs';

const mcp={document:{page:{id:'bookings',actions:[],data:{}}},tools:[]};
const input={driver:'codex',policy:'decisions',text:'Can I get my money back?',threshold:75};
const answer={type:'predicate',name:'airline_only',probability:0.64};
const reply=async()=>({reply:'Read only'});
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
  const desk=wallet(async()=>{replies++;return {reply:'OK'};},undefined,score);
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
  await wallet(reply,undefined,score).compare(input,mcp);
  assert.equal(calls,2);
});

test('even failed classifications spend a slot and never trigger a guarded reply',async()=>{
  let calls=0;
  const desk=wallet(reply,undefined,async()=>{calls++;throw Error('private detail');});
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
  const desk=wallet(offline,undefined,offline);
  for(const [threshold,expected] of [[75,0],[64,1]]){
    const r=await desk.compare({...input,driver:'simulator',threshold},mcp);
    assert.equal(r.decision.probability,0.64);
    assert.equal(r.guarded.calls,expected);
    assert.equal(r.attempts,0);
  }
});
