// @ts-check
import test from 'node:test';
import './cafe-test.mjs';
import assert from 'node:assert/strict';
import {initial, available, execute, update, page, policy, complete, sizes, doses} from './machine.mjs';
import {orderPage,volume,milkDose,milkCapacity} from './machine.mjs';
import {actionIds,actionIdsFor} from './machine.mjs';
import {cremaTools,registerCrema,pagePolyfill} from './webmcp.mjs';
import {base,example,fit,run,heldOut,wins,liveCourse,modes,inspectEleven} from './transfer-core.mjs';

test('WebMCP checks the live order, ownership and phase on every move',async()=>{
  const state=initial(),goal={ml:40,milk:'none',strength:2};
  let now=100,busy=false;
  const {list,act}=cremaTools({state,goal,now:()=>now,busy:()=>busy,apply:id=>execute(state,id,now)});
  const move=action=>act.execute({action});
  for(const input of [null,[],{},'brew',{action:1},{action:'power_on',goal},{action:'codex'},{action:'brew'}]){
    assert.equal((await act.execute(input)).ok,false);
    assert.deepEqual(state,initial());
  }
  const first=await list.execute();
  first.state.tanks.oat=0;first.goal.ml=120;
  assert.equal(state.tanks.oat,180);assert.equal(goal.ml,40);
  busy=true;
  assert.deepEqual((await list.execute()).actions,[]);
  assert.equal((await move('power_on')).error,'agent_busy');
  assert.equal(state.on,false);
  busy=false;
  assert.equal((await move('power_on')).refreshAfterMs,3200);
  assert.equal((await move('power_on')).ok,false);
  now+=3200;update(state,now);
  assert.ok((await list.execute()).actions.includes('brew'));
  goal.milk='oat';
  assert.equal((await move('brew')).ok,false);
  assert.equal((await move('milk_soy')).ok,false);
  assert.ok((await move('milk_oat')).actions.includes('brew'));
  const brewing=await move('brew');
  assert.deepEqual(brewing.actions,[]);
  assert.equal((await move('brew')).ok,false);
  now+=brewing.refreshAfterMs;update(state,now);
  assert.equal((await list.execute()).refreshAfterMs,2800);
  now+=2800;update(state,now);
  assert.equal((await list.execute()).orderReady,true);
  assert.equal(state.tanks.oat,120);
  assert.equal(state.water,110);
});

test('Page drivers use real tool results and reject concurrent or late actions',async()=>{
  const state=initial(),goal={ml:40,milk:'none',strength:2},origin='https://example.test';
  let busy=true;
  const trace=[];
  const tools=cremaTools({state,goal,busy:()=>busy,apply:id=>execute(state,id,0),
    report:(name,result)=>trace.push([name,result.action])});
  const context={
    async getTools(){return [tools.list,tools.act].map(tool=>({...tool,origin}))},
    async executeTool(tool,input){return JSON.stringify(await tool.execute(input))}
  };
  assert.deepEqual((await tools.list.execute()).actions,[]);
  const read=await tools.invoke(context,origin,undefined,true);
  assert.deepEqual(read.actions,orderPage(state,goal).actions);
  assert.equal((await tools.act.execute({action:'power_on'})).error,'agent_busy');
  const result=await tools.invoke(context,origin,'power_on',true);
  assert.equal(result.state.phase,'heating');
  assert.deepEqual(trace.at(-1),['execute','power_on']);
  await assert.rejects(tools.invoke(context,'https://other.test','power_off',true));
  await assert.rejects(tools.invoke({...context,async executeTool(tool,input){
    assert.equal((await tool.execute({...input,action:'fill_water'})).error,'agent_busy');
    tools.cancel();
    busy=false;
    return tool.execute(input);
  }},origin,'power_off',true));
  assert.equal(state.water,150);
  assert.equal(state.on,true);
  assert.ok((await tools.invoke(context,origin,'power_off')).ok);
});

test('The scoped polyfill serves the same order without a browser API',async()=>{
  const state=initial(),goal={ml:80,milk:'oat',strength:3},origin='https://example.test';
  const context=pagePolyfill(origin);
  const tools=cremaTools({state,goal,busy:()=>true,apply:id=>execute(state,id,0)});
  assert.equal(await registerCrema(context,tools),'polyfillTools');
  const entries=await context.getTools();
  assert.deepEqual(entries.map(t=>t.name),['list_actions','set_order','execute']);
  await assert.rejects(context.executeTool({...entries[0]}));
  for(let i=0;i<10;i++){
    const screen=await tools.invoke(context,origin,undefined,true);
    assert.deepEqual(screen.actions,orderPage(state,goal).actions);
    if(screen.orderReady)break;
    const id=policy(screen,goal);
    assert.ok(id);
    await tools.invoke(context,origin,id,true);
    while(state.duration)update(state,state.since+state.duration);
  }
  assert.ok(complete(state,goal));
  assert.equal(state.tanks.oat,120);
});

test('WebMCP registers all three tools or rolls back to local controls',async()=>{
  const tools=cremaTools({state:initial(),goal:{ml:40,strength:2},busy:()=>false,apply:()=>{}});
  assert.equal(await registerCrema(undefined,tools),'localOnly');
  const registered=new Set();
  const context={async registerTool(tool,{signal}){
    registered.add(tool.name);
    signal.addEventListener('abort',()=>registered.delete(tool.name));
  }};
  for(const broken of [tools.list,tools.order,tools.act]){
    assert.equal(await registerCrema({async registerTool(tool,opts){
      if(tool===broken)throw Error('unsupported');
      await context.registerTool(tool,opts);
    }},tools),'toolError');
    assert.equal(registered.size,0);
  }
  assert.equal(await registerCrema(context,tools),'nativeTools');
  assert.deepEqual([...registered],['list_actions','set_order','execute']);
});

test('set_order accepts only what the machine offers and changes nothing else',async()=>{
  const state=initial(),goal={ml:80,strength:3,milk:'none'};
  let busy=false;
  const placed=[],trace=[];
  const {order,list}=cremaTools({state,goal,busy:()=>busy,apply:()=>assert.fail('moved'),now:()=>0,
    place:next=>{placed.push(next);Object.assign(goal,next)},report:(name,result,input)=>trace.push([name,result.ok,input])});
  const offered={ml:[...sizes],strength:[1,2,3],milk:[...milkTypes]};
  const good={ml:120,strength:3,milk:'oat'};
  for(const [change,refused] of /** @type {[any,string[]][]} */([[{ml:500},['ml']],[{ml:'120'},['ml']],[{ml:NaN},['ml']],[{strength:0},['strength']],[{strength:'strong'},['strength']],
    [{milk:'almond'},['milk']],[{milk:'OAT'},['milk']],[{milk:null},['milk']],[{milk:'constructor'},['milk']],[{milk:['oat']},['milk']],[{ml:500,strength:9,milk:'rum'},['ml','strength','milk']]])){
    const result=await order.execute({...good,...change});
    assert.deepEqual([result.ok,result.error,result.refused],[false,'not_offered',refused],JSON.stringify(change));
    assert.deepEqual(result.offered,offered);
    assert.deepEqual(result.goal,goal);
  }
  for(const bad of [undefined,null,[],'oat',{},{ml:120},{...good,sugar:2},{...good,turn:'x'},{ml:120,strength:3,action:'brew'}]){
    assert.equal((await order.execute(bad)).error,'invalid_input',JSON.stringify(bad));
  }
  busy=true;
  assert.equal((await order.execute(good)).error,'agent_busy');
  busy=false;
  assert.deepEqual([placed,goal,state],[[],{ml:80,strength:3,milk:'none'},initial()]);
  assert.ok(trace.every(([name,ok])=>name==='set_order'&&ok===false));
  const result=await order.execute(good);
  assert.equal(result.ok,true);
  assert.deepEqual(result.goal,good);
  assert.deepEqual(result.actions,orderPage(state,good).actions);
  assert.ok(result.actions.includes('milk_oat')&&!result.actions.includes('milk_soy'));
  assert.deepEqual([placed,goal,state],[[good],good,initial()],'the machine itself has not moved');
  assert.deepEqual(trace.at(-1),['set_order',true,good]);
  assert.deepEqual((await list.execute()).goal,good);
  // What the schema tells a model is what the code accepts.
  const {properties,required}=order.inputSchema;
  assert.deepEqual([properties.ml.enum,properties.strength.enum,properties.milk.enum,required],[offered.ml,offered.strength,offered.milk,['ml','strength','milk']]);
  assert.equal(order.annotations,undefined,'it is not a read-only tool');
});

test('Every order set through WebMCP can be finished, also in the middle of another one',async()=>{
  for(const ml of sizes)for(const strength of [1,2,3])for(const milk of milkTypes)for(const phase of ['off','heating','ready','pouring','frothing','full']){
    const state=initial(),goal={ml:40,strength:2,milk:'soy'};
    let now=0;
    const {order,act}=cremaTools({state,goal,busy:()=>false,now:()=>now,apply:id=>execute(state,id,now)});
    const rest=()=>{while(state.duration)update(state,now=state.since+state.duration)};
    if(phase!=='off'){
      execute(state,'power_on',0);
      if(phase!=='heating')rest();
      if(['pouring','frothing','full'].includes(phase)){
        execute(state,'milk_soy',now);execute(state,'brew',now);
        if(phase!=='pouring')update(state,now=state.since+state.duration);
        if(phase==='full')rest();
      }
    }
    const before=structuredClone(state),next={ml,strength,milk};
    const set=await order.execute(next);
    assert.equal(set.ok,true);
    assert.deepEqual(state,before,phase+' goes on as it was');
    if(state.duration){assert.ok(set.refreshAfterMs>0);assert.deepEqual(set.actions.includes('brew'),false)}
    for(let i=0;i<10&&!complete(state,goal);i++){
      rest();
      if(complete(state,goal))break;
      const id=policy(orderPage(state,goal),goal);
      assert.equal((await act.execute({action:id})).ok,true,phase+' '+id);
    }
    rest();
    assert.ok(complete(state,next),phase+JSON.stringify(next));
  }
});

test('Lesson 11 exposes the power loop and two separate, reproducible interventions',()=>{
  const {lessons,passes}=inspectEleven(),counter=inspectEleven(80);
  assert.deepEqual(lessons.map(l=>l.result.wins),[48,48,0,48]);
  assert.deepEqual(passes.map(p=>p.wins),[48,48,32,32,0,0,0,0]);
  assert.deepEqual(passes.at(-1),lessons[2].result);
  const course=liveCourse(1);
  for(let i=1;i<=12;i++){
    const point=course.step();
    if(i<9)continue;
    const lesson=lessons[i-9],model=point.models.get('scratch');
    assert.deepEqual(point.order,lesson.order);
    assert.deepEqual(run(example,true,model),lesson.result.original);
    assert.equal(wins(model,heldOut,true),lesson.result.wins);
  }
  const r=lessons[2].result;
  assert.ok(r.off>r.size&&lessons[1].result.off<lessons[1].result.size);
  assert.deepEqual([r.loops,r.changed,r.corrected],[48,48,48]);
  assert.deepEqual(r.alternative.intervention,{step:3,from:'power_off',to:'size_120'});
  assert.deepEqual(counter.lessons.slice(0,2),lessons.slice(0,2));
  assert.equal(counter.lessons[2].result.wins,48);
  assert.deepEqual(counter.lessons[2].trace.filter(id=>id!=='size_80'),lessons[2].trace);
  assert.equal(r.original.success,false);
  assert.equal(r.alternative.success,true);
});

test('Live learners share the first demonstration and keep independent, replayable checkpoints',()=>{
  const course=liveCourse(1),before=structuredClone(base);
  const initial=structuredClone(course.start);
  const first=course.step();
  for(const id of modes){
    assert.deepEqual(initial.models.get(id),fit(id,0,1));
    assert.deepEqual(first.models.get(id),fit(id,1,1));
  }
  const saved=structuredClone(first);
  const repeat=liveCourse(1);
  assert.deepEqual(repeat.step(),first);
  for(let i=2;i<=14;i++){
    const p=course.step();
    assert.equal(p.count,i);
    assert.deepEqual(p,repeat.step());
    assert.notEqual(p.order?.goal.ml,example.goal.ml);
    if(i===14)assert.ok(run(example,true,p.models.get('adapter')).success);
  }
  assert.deepEqual(course.start,initial);
  assert.deepEqual(first,saved);
  assert.deepEqual(base,before);
});

test('Refill interlock changes the task and a detachable adapter leaves the original scorer intact',()=>{
  const before=JSON.stringify(base);
  assert.ok(run(example,false,base).success);
  assert.equal(run(example,true,base).success,false);
  assert.deepEqual(run(example,true,fit('adapter',0,1)),run(example,true,base));
  const adapted=fit('adapter',32,1);
  assert.equal(adapted.hidden.length,base.hidden.length+4);
  assert.deepEqual(run(example,true,adapted).trace.slice(0,2),['fill_water','power_on']);
  assert.equal(wins(adapted,heldOut,true),heldOut.length);
  assert.equal(wins(fit('full',8,1),heldOut,true),heldOut.length);
  assert.equal(JSON.stringify(base),before);
});
import {languages,strings,t,setLanguage,drinkSummary} from './i18n.mjs';
import {canUseCodex} from './driver.mjs';
import {allowDiscovery,discover,localLink,readRecipe,siteOrigin,setupPrompt,websiteDriver} from './connect.mjs';
import {createLab} from './server.mjs';
import {websiteOrders} from './orders.mjs';
import {once} from 'node:events';

test('setup explains opting in to same-page orders and interactive sign-in',()=>{
  assert.ok(setupPrompt.includes('https://github.com/missionbound-labs/labs.git'));
  assert.ok(setupPrompt.includes('codex login status'));
  assert.ok(setupPrompt.includes('npm run lab:18 -- --connect --orders'));
  assert.ok(setupPrompt.includes('confirm the order there myself'));
  for(const key of ['installHelp','installCodex','copySetup','probeHelp','localHelp','previewHelp','codexReady','waitingCodex']){
    assert.equal(strings[key].length,languages.length);
  }
});

test('a helper starting after setup can become ready without sending a recipe or credentials',async()=>{
  let attempts=0;
  /** @type {typeof fetch} */
  const request=async(url,opts)=>{
    assert.equal(String(url),'http://127.0.0.1:8518/crema-status');
    assert.equal(opts?.credentials,'omit');
    assert.equal(opts?.redirect,'error');
    assert.equal(opts?.body,undefined);
    attempts++;
    if(attempts===1)throw Error('not running');
    return Response.json({crema:1,codex:attempts===3});
  };
  assert.equal(await discover(request),false);
  assert.equal(await discover(request),false);
  assert.equal(await discover(request),'legacy');
  assert.equal(await discover(async()=>Response.json({crema:1,codex:true,orders:true})),'direct');
});

test('Status discovery remains separate from order access',async()=>{
  assert.ok(allowDiscovery(true,siteOrigin,'/crema-status'));
  assert.ok(!allowDiscovery(false,siteOrigin,'/crema-status'));
  for(const path of ['/choose','/capabilities','/','/driver.mjs'])assert.ok(!allowDiscovery(true,siteOrigin,path));
  for(const from of [undefined,siteOrigin+'.example','null','http://missionboundlabs.com']){
    assert.ok(!allowDiscovery(true,from,'/crema-status'));
  }
  assert.ok(await discover(async()=>Response.json({crema:1,codex:true})));
  for(const data of [{codex:true},{crema:1,codex:false},{crema:1,codex:'true'}]){
    assert.ok(!await discover(async()=>Response.json(data)));
  }
  assert.ok(!await discover(async()=>{throw Error('No helper')}));
});

test('Only valid Crema recipe values enter the optional local fallback',()=>{
  const drink={ml:120,strength:2,milk:'oat'};
  const link=new URL(localLink('he',drink));
  assert.equal(link.origin,'http://127.0.0.1:8518');
  assert.equal(link.searchParams.get('lang'),'he');
  link.searchParams.set('auto','true');
  assert.deepEqual(readRecipe(link.searchParams),drink);
  for(const [key,value] of [['milk','other'],['coffee','-1'],['strength','7']]){
    const query=new URLSearchParams(link.searchParams);
    query.set(key,value);
    assert.equal(readRecipe(query),null);
  }
});

test('Website orders reject free text and stale tickets and stop after six proposals',async()=>{
  let now=0,calls=0;
  const service=websiteOrders(async({state})=>{calls++;return state.on?'power_off':'power_on'},()=>now);
  const state=page(initial()).state,goal={ml:80,milk:'none',strength:2};
  for(const data of [null,{state,goal,prompt:'text'},{state,goal:{...goal,milk:'unknown'}},
    {state:{...state,water:-1},goal},{state:{...state,tanks:{...state.tanks,oat:'text'}},goal},
    {state:{...state,phase:'pouring'},goal},{state:{...state,actions:['brew']},goal}]){
    assert.equal(service.start(data),null);
  }
  const expired=service.start({state,goal});
  now+=600001;
  assert.equal(await service.step(expired),null);
  const first=service.start({state,goal});
  let ticket=service.start({state,goal});
  assert.equal(await service.step(first),null);
  assert.equal(await service.step({...ticket,extra:'text'}),null);
  for(let i=0;i<6;i++){
    const result=await service.step(ticket);
    assert.ok(result);
    assert.equal(await service.step(ticket),null);
    ticket={token:result.token};
  }
  assert.equal(ticket.token,null);
  assert.equal(await service.step(ticket),null);
  assert.equal(calls,6);
});

test('Website driver stops before any paid step if control returns to the human',async()=>{
  let requests=0;
  const driver=websiteDriver(async()=>{
    requests++;
    driver.stop();
    return Response.json({token:'unused'});
  });
  await assert.rejects(driver.choose(page(initial()),{ml:80,strength:2,milk:'oat'}));
  assert.equal(requests,1);
});

for(const orders of [false,true])test('Loopback website order opt-in = '+orders,async t=>{
  let calls=0;
  const server=createLab({connected:true,orders,signedIn:async()=>{},choose:async(screen,goal)=>{
    calls++;
    assert.deepEqual(screen,orderPage(machine,goal));
    return policy(screen,goal);
  }});
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>{server.close();server.closeAllConnections()});
  const address=server.address();
  assert.ok(address&&typeof address==='object');
  const url='http://127.0.0.1:'+address.port;
  const machine=initial(),goal={ml:120,strength:2,milk:'oat'};
  machine.tanks.oat=0;
  machine.ml=120;
  const data={state:page(machine).state,goal};
  const send=(path,origin=siteOrigin,body=data,type='application/json')=>fetch(url+path,{
    method:'POST',headers:{Origin:origin,'Content-Type':type},body:JSON.stringify(body)
  });
  for(const path of ['/crema-order','/crema-step']){
    for(const origin of ['null','https://example.com',siteOrigin+'.example']){
      const bad=await send(path,origin);
      assert.equal(bad.status,403);
      assert.equal(bad.headers.get('access-control-allow-origin'),null);
    }
    const preflight=await fetch(url+path,{method:'OPTIONS',headers:{Origin:siteOrigin,'Access-Control-Request-Method':'POST'}});
    assert.equal(preflight.status,orders?204:403);
    if(orders)assert.equal(preflight.headers.get('access-control-allow-headers'),'Content-Type');
  }
  assert.equal((await send('/choose')).status,403);
  assert.equal((await send('/crema-order',siteOrigin,data,'text/plain')).status,403);
  const request=async(path,opts)=>{
    const res=await fetch(url+new URL(path).pathname,{...opts,headers:{...opts.headers,Origin:siteOrigin}});
    assert.equal(res.headers.get('access-control-allow-origin'),siteOrigin);
    return res;
  };
  assert.equal(await discover(request),orders?'direct':'legacy');
  assert.equal(calls,0);
  if(!orders){assert.equal((await send('/crema-order')).status,403);return}
  const driver=websiteDriver(request);
  const actions=[];
  while(!complete(machine,goal)){
    const id=await driver.choose(orderPage(machine,goal),goal);
    actions.push(id);
    execute(machine,id,0);
    while(machine.duration)update(machine,machine.since+machine.duration);
  }
  assert.deepEqual(actions,['power_on','milk_oat','refill_oat','brew']);
  assert.equal(machine.tanks.oat,120);
  await assert.rejects(driver.choose(page(machine),goal));
  assert.equal(calls,4);
});

test('Codex requires both a loopback page and positive evidence from its own server',async()=>{
  let probes=0;
  const availableHere=async (url,options)=>{
    probes++;
    assert.equal(url,'/capabilities');
    assert.equal(options.method,'POST');
    assert.equal(options.mode,'same-origin');
    assert.equal(options.redirect,'error');
    return Response.json({codex:true});
  };
  for(const host of ['missionboundlabs.com','localhost.example','127.0.0.1.example','']){
    assert.equal(await canUseCodex(host,availableHere),false);
  }
  assert.equal(probes,0);
  for(const host of ['localhost','127.0.0.1']){
    assert.equal(await canUseCodex(host,availableHere),true);
    for(const reply of [false,'true',null,undefined]){
      assert.equal(await canUseCodex(host,async()=>Response.json({codex:reply})),false);
    }
    assert.equal(await canUseCodex(host,async()=>new Response('offline')),false);
    assert.equal(await canUseCodex(host,async()=>Response.json({codex:true},{status:403})),false);
    assert.equal(await canUseCodex(host,async()=>{throw Error('no server')}),false);
  }
  assert.equal(probes,2);
});

test('Manual preview and agent order use independent recipes and include the milk dose',()=>{
  const machine=initial(),goal={ml:110,strength:2,milk:'dairy'};
  try{
    setLanguage('en');
    assert.deepEqual(drinkSummary(machine),{coffee:'Espresso',addition:'No milk',total:'40 ml'});
    assert.deepEqual(drinkSummary(goal),{coffee:'Lungo · 110 ml',addition:'Dairy milk · 60 ml',total:'170 ml'});
    for(const code of languages){
      setLanguage(code);
      for(const ml of sizes)for(const milk of ['none','oat','soy','dairy']){
        const summary=drinkSummary({ml,milk});
        assert.ok(summary.coffee.includes(t('recipe'+ml)));
        assert.ok(summary.addition.includes(t('milk_'+milk)));
        assert.equal(summary.total,t('ml',milk==='none'?ml:ml+milkDose));
      }
    }
  }finally{setLanguage('en')}
});
import spec from './volume.json' with {type:'json'};
import {dial,readVolume,recipes} from './volume.mjs';
import {rank,inputCount} from './neural.mjs';
import weights from './weights.json' with {type:'json'};
import {milkTypes} from './machine.mjs';

test('The neural driver scores only offered actions and waits through heat and pour',()=>{
  assert.equal(weights.hidden.length,weights.output.length);
  assert.ok(weights.hidden.every(row=>row.length===inputCount+1));
  const s=initial(),goal={ml:120,strength:2,milk:'oat'};
  const screen=orderPage(s,goal);
  const predicted=rank(weights,screen,goal);
  assert.deepEqual(predicted.map(r=>r.id).sort(),[...screen.actions].sort());
  assert.ok(predicted.every((r,i)=>Number.isFinite(r.score)&&(!i||r.score<=predicted[i-1].score)));
  assert.equal(predicted[0].id,'power_on');
  assert.deepEqual(rank(weights,{...screen,actions:[]},goal),[]);
  // A learned scorer must still use its weights. Negating the output reverses its preference.
  const flipped={...weights,output:weights.output.map(v=>-v)};
  assert.notEqual(rank(flipped,screen,goal)[0].id,predicted[0].id);
  execute(s,'power_on',0);
  assert.deepEqual(rank(weights,orderPage(s,goal),goal),[]);
  update(s,3200);execute(s,'brew',3300);
  assert.deepEqual(rank(weights,orderPage(s,goal),goal),[]);
});

test('Neural handoff completes all orders from normal, depleted, missing-cup and previous-drink states',()=>{
  for(const ml of sizes)for(const strength of [1,2,3])for(const milk of milkTypes){
    for(const setup of [{},{water:0,beans:0},{cup:'absent'},{cup:'full',milk:'soy',beans:0,water:0}]){
      const s={...initial(),...setup,tanks:{oat:0,dairy:0,soy:0}};
      const goal={ml,strength,milk};
      for(let i=0;i<10&&!complete(s,goal);i++){
        const screen=orderPage(s,goal);
        const action=rank(weights,screen,goal)[0]?.id;
        assert.ok(screen.actions.includes(action));
        execute(s,action,i*20000);
        while(s.duration)update(s,s.since+s.duration);
      }
      assert.ok(complete(s,goal),JSON.stringify({setup,goal}));
      assert.deepEqual(rank(weights,orderPage(s,goal),goal),[]);
    }
  }
});

test('Volume specification supplies every dial stop, translated recipe and agent action',()=>{
  const control=dial(sizes);
  assert.equal(new Set(control.angles).size,spec.options.length);
  assert.equal(control.at(-1),sizes[0]);
  assert.equal(control.at(sizes.length),sizes.at(-1));
  assert.equal(control.next(sizes.length-1),sizes[0]);
  assert.equal(initial().ml,spec.initialMl);
  for(const [i,{ml,name}] of spec.options.entries()){
    assert.equal(control.at(i),ml);
    assert.equal(control.rotation(ml),-control.angles[i]);
    if(i>0)assert.equal(control.next(i-1),ml);
    const id='size_'+ml;
    assert.ok(actionIds.includes(id));
    const s=ready();
    if(s.ml!==ml){
      assert.ok(orderPage(s,{ml,strength:2}).actions.includes(id));
      execute(s,id,3300);
    }
    assert.equal(s.ml,ml);
    assert.ok(!available(s).includes(id));
    for(const lang of languages){
      setLanguage(lang);assert.equal(t('recipe'+ml),name[lang]);
    }
  }
  setLanguage('en');
});

test('A new volume adds one position without changing strength or accepting invalid definitions',()=>{
  const base={initialMl:40,orderMl:40,options:[{ml:40,strength:2,name:{en:'Coffee',ru:'Кофе',he:'קפה'}}]};
  const extra={ml:120,strength:2,name:{en:'Test',ru:'Тест',he:'בדיקה'}};
  const extend=option=>readVolume({...base,options:[...base.options,option]});
  const extended=extend(extra);
  assert.equal(extended.recipes.at(-1)?.action,'size_120');
  assert.ok(!actionIdsFor(readVolume(base).recipes).includes('size_120'));
  assert.ok(actionIdsFor(extended.recipes).includes('size_120'));
  assert.equal(dial(extended.sizes).at(999),120);
  assert.equal(doses.length,3);
  assert.throws(()=>extend(base.options[0]),/increasing/);
  assert.throws(()=>extend({...extra,ml:301}),/water tank/);
  assert.throws(()=>extend({...extra,strength:4}),/strength/);
  assert.throws(()=>extend({...extra,name:{...extra.name,he:''}}),/Missing he/);
  assert.throws(()=>readVolume({...spec,initialMl:-1}),/default/);
});

test('The delegated policy finishes each recipe with oat milk and charges exact quantities',()=>{
  for(const {ml,strength} of recipes){
    const s=ready(),goal={ml,strength,milk:'oat'};
    execute(s,'fill_water',3200);
    for(let i=0;i<6&&!s.duration;i++){
      const screen=orderPage(s,goal),action=policy(screen,goal);
      assert.ok(action&&screen.actions.includes(action));
      execute(s,action,3300+i);
    }
    assert.equal(s.phase,'pouring');
    assert.equal(s.water,300-ml);
    update(s,s.since+s.duration);
    assert.equal(s.phase,'frothing');
    update(s,s.since+s.duration);
    assert.ok(complete(s,goal));
    assert.equal(volume(s),ml+60);
    assert.equal(s.tanks.oat,milkCapacity-60);
  }
});

test('Three served cups drain one tank across power cycles and the fourth needs a refill',()=>{
  for(const milk of milkTypes.slice(1)){
    const s=ready();
    let now=3200;
    const act=id=>execute(s,id,now);
    const advance=()=>assert.equal(update(s,now+=s.duration),true);
    act('milk_'+milk);
    act('strength_1');
    for(let n=1;n<=3;n++){
      act('brew');advance();advance();
      act('serve');act('place_cup');
      act('power_off');act('power_on');advance();
      assert.deepEqual([s.water,s.beans,s.served],[150-40*n,25-7*n,n]);
      assert.deepEqual(s.tanks,{...initial().tanks,[milk]:180-60*n});
    }
    assert.throws(()=>act('brew'),/needWater/);
    act('fill_water');
    assert.throws(()=>act('brew'),/needBeans/);
    act('add_beans');
    assert.throws(()=>act('brew'),new RegExp('refill_'+milk));
    assert.deepEqual([s.water,s.beans,s.tanks[milk]],[300,50,0]);
    const goal={ml:40,strength:1,milk};
    assert.equal(policy(orderPage(s,goal),goal),'refill_'+milk);
    act('milk_none');act('brew');advance();
    assert.equal(s.tanks[milk],0);
    act('serve');act('place_cup');act('milk_'+milk);act('refill_'+milk);
    assert.deepEqual(s.tanks,initial().tanks);
  }
});

test('All localizations cover every control, including milk and the 3D labels',()=>{
  for(const row of Object.values(strings)){
    assert.equal(row.length,languages.length);
    assert.ok(row.every(text=>text.trim().length>0));
  }
  for(const language of languages){
    setLanguage(language);
    for(const key of [...actionIds,'size','strength','milk','oatMark','soyMark','dairyMark']){
      assert.notEqual(t(key),key);
    }
  }
});

test('Changing language during a pour preserves the order, dose and available actions',()=>{
  const s=ready(),goal={ml:40,strength:2,milk:'soy'};
  execute(s,'milk_soy',3300);
  execute(s,'brew',3400);
  const before=orderPage(s,goal);
  for(const lang of ['en','ru','he','en']){
    setLanguage(lang);assert.deepEqual(orderPage(s,goal),before);
  }
  update(s,8100);update(s,10900);
  assert.ok(complete(s,goal));
  assert.equal(s.tanks.soy,120);
});

function ready(){
  const s=initial();
  execute(s,'power_on',0);
  assert.equal(update(s,3200),true);
  return s;
}

test('No brewing before heat, no delayed heat after switching off',()=>{
  const s=initial();
  assert.throws(()=>execute(s,'brew',0));
  execute(s,'power_on',10);
  assert.equal(update(s,3209),false);
  assert.throws(()=>execute(s,'brew',3209));
  execute(s,'power_off',3209);
  assert.equal(update(s,8000),false);
  assert.equal(s.phase,'off');
});

test('Stale, forged or impossible controls never change the machine',()=>{
  const s=ready();
  assert.ok(page(s).actions.includes('brew'));
  execute(s,'remove_cup',3300);
  const before={...s};
  for(const id of ['brew','size_500','strength_0','set_water','edit_scene','serve']){
    assert.throws(()=>execute(s,id,3400));
    assert.deepEqual(s,before);
  }
  for(const shortages of [{water:39},{beans:9}]){
    const low={...ready(),...shortages};
    assert.ok(!available(low).includes('brew'));
    assert.throws(()=>execute(low,'brew',3300));
  }
});

test('A pour consumes one dose, locks controls and preserves the finished recipe',()=>{
  const s=ready();
  execute(s,'brew',4000);
  assert.deepEqual(available(s),[]);
  for(const id of ['place_cup','power_off','brew','serve','size_80'])
    assert.throws(()=>execute(s,id,4200));
  assert.equal(update(s,8699),false);
  assert.equal(update(s,8700),true);
  assert.equal(update(s,9000),false);
  assert.deepEqual([s.water,s.beans,s.cup],[110,15,'full']);
  assert.throws(()=>execute(s,'strength_3',9000));
  assert.throws(()=>execute(s,'brew',9000));
  execute(s,'serve',9000);
  assert.equal(s.served,1);
  assert.ok(!available(s).includes('brew'));
});

test('Local handoff can finish every size and strength, even after another drink',()=>{
  const s=initial();
  let now=0;
  for(const ml of sizes)for(const strength of [1,2,3]){
    const goal={ml,strength};
    for(let i=0;i<12&&!complete(s,goal);i++){
      now+=8000;
      update(s,now);
      const screen=page(s);
      const id=policy(screen,goal);
      if(!id)continue;
      assert.ok(screen.actions.includes(id));
      execute(s,id,now);
    }
    assert.ok(complete(s,goal));
    assert.equal(policy(page(s),goal),null);
    assert.ok(s.water>=0&&s.beans>=0);
  }
  assert.equal(s.served,sizes.length*doses.length-1);
});

test('Handoff from a partial manual setup preserves matching controls',()=>{
  const s=ready(),goal={ml:80,strength:3};
  execute(s,'size_80',3300);
  assert.equal(policy(page(s),goal),'strength_3');
  execute(s,'strength_3',3400);
  assert.equal(policy(page(s),goal),'brew');
  execute(s,'brew',3500);
  assert.equal(policy(page(s),goal),null);
  assert.equal(s.beans,25-doses[2]);
  update(s,9300);
  assert.ok(complete(s,goal));
});

test('Coffee precedes milk, the selected tank is charged once and cannot be swapped mid-cycle',()=>{
  const s=ready();
  execute(s,'milk_oat',3200);
  const before=page(s);
  execute(s,'brew',3300);
  assert.equal(s.tanks.oat,milkCapacity);
  assert.throws(()=>execute(s,'milk_dairy',3500));
  assert.ok(update(s,8000));
  assert.equal(s.phase,'frothing');
  assert.deepEqual(s.tanks,{dairy:180,oat:120,soy:180});
  assert.equal(before.state.tanks.oat,milkCapacity);
  assert.deepEqual(available(s),[]);
  assert.throws(()=>execute(s,'serve',8100));
  assert.equal(update(s,10799),false);
  assert.ok(update(s,10800));
  assert.equal(volume(s),100);
  assert.equal(s.tanks.oat,milkCapacity-milkDose);
  assert.ok(complete(s,{ml:40,strength:2,milk:'oat'}));
  assert.equal(complete(s,{ml:40,strength:2}),false);
});

test('An oat order cannot offer a substitute or a premature brew',()=>{
  const s=ready(), goal={ml:40,strength:2,milk:'oat'};
  s.tanks.oat=0;
  execute(s,'milk_soy',3300);
  const actions=orderPage(s,goal).actions;
  assert.deepEqual(actions.filter(a=>a.startsWith('milk_')),['milk_oat']);
  assert.ok(!actions.includes('brew'));
  execute(s,'milk_oat',3400);
  assert.throws(()=>execute(s,'brew',3450));
  assert.throws(()=>execute(s,'refill_soy',3450));
  assert.equal(policy(orderPage(s,goal),goal),'refill_oat');
  execute(s,'refill_oat',3500);
  assert.equal(s.tanks.oat,milkCapacity);
  assert.equal(policy(orderPage(s,goal),goal),'brew');
});

test('Handoffs switch among all milk types and black coffee, even with empty supplies',()=>{
  const s=initial();
  s.tanks={dairy:0,oat:0,soy:0};
  let now=0;
  for(const milk of ['soy','dairy','oat','none']){
    const goal={ml:110,strength:3,milk};
    for(let i=0;i<14&&!complete(s,goal);i++){
      now+=8000;
      update(s,now);
      if(s.duration||complete(s,goal))continue;
      const action=policy(orderPage(s,goal),goal);
      assert.ok(action);
      execute(s,action,now);
    }
    assert.ok(complete(s,goal));
  }
  assert.deepEqual(s.tanks,{dairy:120,oat:120,soy:120});
});
