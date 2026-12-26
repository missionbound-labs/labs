// @ts-check
import {initial,available,execute,update,policy,complete,blocker,sizes} from './machine.mjs';
import {t,language,languages,setLanguage,drinkSummary} from './i18n.mjs';
import {chooseMove,readOrder,canUseCodex} from './driver.mjs';
import {isGoal,maxText,maxEarlier} from './chat.mjs';
import {setupPrompt} from './setup.mjs';
import {createScene} from './scene.mjs';
import {milkTypes,milkDose,milkCapacity,volume,orderPage} from './machine.mjs';
import {createSound} from './sound.mjs';
import {cremaTools,registerCrema,pagePolyfill} from './webmcp.mjs';
import {recipes,order} from './volume.mjs';
import volumeSpec from './volume.json' with {type:'json'};
import {rank} from './neural.mjs';
import weights from './weights.json' with {type:'json'};
/** @param {string} id @returns {any} */
const $=id=>document.getElementById(id);
const paths={
  controls:'M3 7h4m4 0h10M3 17h10m4 0h4M7 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0m6 10a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  audio:'M3 9h4l5-5v16l-5-5H3z M16 8q4 4 0 8 M19 5q7 7 0 14',
  silent:'M3 9h4l5-5v16l-5-5H3z M16 9l6 6m0-6-6 6',
  power:'M12 2v10 M6 5a9 9 0 1 0 12 0',
  water:'M12 2Q5 11 5 15a7 7 0 0 0 14 0Q19 11 12 2ZM8 15q0 3 3 3',
  beans:'M20 4C13 -3 -3 13 4 20S27 11 20 4ZM20 4C8 5 16 18 4 20',
  cup:'M3 6h14v8a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6zM17 8h2a3 3 0 0 1 0 6h-2',
  brew:'M3 9h14v4a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6zM17 10h2a2.5 2.5 0 0 1 0 5h-2M7 6q2-1 0-4M12 6q2-1 0-4M2 22h17',
  reset:'M3 4v6h6M3 10a9 9 0 1 1 1 7',
  view:'M2 7V3h5M17 3h5v4M22 17v4h-5M7 21H2v-4M6 9l6-3 6 3v6l-6 3-6-3zM6 9l6 3 6-3M12 12v6',
  chat:'M4 4h16q2 0 2 2v9q0 2-2 2h-9l-5 4v-4H4q-2 0-2-2V6q0-2 2-2ZM7 9h10M7 13h6',
  code:'M7 6l-6 6 6 6M17 6l6 6-6 6M14 3l-4 18',
  agent:'M5 7h14q2 0 2 2v9q0 2-2 2H5q-2 0-2-2V9q0-2 2-2ZM12 7V3m-2 0h4M8 12v2M16 12v2M1 12v4M23 12v4'
};
document.querySelectorAll('i[data-icon]').forEach(i=>{
  i.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[i.getAttribute('data-icon')||'']+'"/></svg>';
});
const goal={ml:order.ml,strength:order.strength,milk:'none'};
$('target').value=String(goal.strength);
$('volumeJson').textContent=JSON.stringify(volumeSpec,null,2);
const state=initial();
// Use the same left-to-right order as the three physical bottles, even in RTL.
const gauges=milkTypes.slice(1).map(key=>{
  const cell=document.createElement('button'),name=document.createElement('span');
  cell.type='button';
  cell.onclick=()=>manual('milk_'+(state.milk===key?'none':key));
  const amount=document.createElement('bdi'),bar=document.createElement('meter');
  bar.max=milkCapacity;
  bar.setAttribute('aria-hidden','true');
  cell.append(name,amount,bar);
  $('stocks').append(cell);
  return {key,cell,name,amount,bar};
});
for(const key of ['milk','targetMilk']){
  for(const id of milkTypes)$(key).add(new Option('',id));
}
$('targetMilk').value=goal.milk;
let muted=false;
try{muted=localStorage.getItem('crema-chat-muted')==='true'}catch{}
/** @type {AudioContext | undefined} */
let ctx;
/** @type {ReturnType<typeof createSound> | undefined} */
let sound;
function soundIcon(){
  $('sound').title=t(muted?'unmute':'mute');
  $('sound').setAttribute('aria-pressed',String(!muted));
  $('sound').querySelector('path').setAttribute('d',muted?paths.silent:paths.audio)
}
function unlock(){
  if(muted)return;
  try{
    ctx??=new AudioContext();
    sound??=createSound(ctx);
    if(ctx.state==='suspended')void ctx.resume().catch(()=>flash('noAudio',true));
  }catch{muted=true;soundIcon();flash('noAudio',true)}
}
for(const event of ['pointerdown','keydown','click'])document.addEventListener(event,unlock,true);
$('sound').onclick=()=>{
  muted=!muted;
  unlock();soundIcon();sound?.mute(muted);
  if(!muted)sound?.play('size_'+state.ml);
  try{localStorage.setItem('crema-chat-muted',String(muted))}catch{}
};
soundIcon();
let agent=false,driver='local',epoch=0,history=0,calls=0,last='',timer=0,notice=0;
const liveLimit=10;
/** Actions the machine turned down in this order. @type {string[]} */
let refused=[];
/** Ends the model turn in progress, if any. @type {AbortController|undefined} */
let turn;
/** @type {ReturnType<typeof createScene> extends Promise<infer R>?R:any} */
let scene;
const actor=()=>agent?driver:'human';
const modes=['local','neural','codex'];
const cupAction=()=>state.cup==='full'?'serve':state.cup==='empty'?'remove_cup':'place_cup';
// Store semantic messages, so even past events change language without replaying the order.
const unit=n=>({key:'ml',n});
const label=()=>['recipe'+goal.ml,unit(volume(goal)),'strength_'+goal.strength,'milk_'+goal.milk];
function render(parts){
  // {text} is somebody's own words. They are never looked up or translated.
  return (Array.isArray(parts)?parts:[parts]).map(p=>typeof p==='string'?t(p):'text' in p?p.text:t(p.key,p.n)).join(' · ');
}
let note='start',hint='hint';
const events=[];
let viaBrowser=false,toolsReady=false;
function traceCall(name,output){
  const call=output.action?name+'("'+output.action+'")':name+'()';
  const detail=output.error||output.state.phase+' · actions['+output.actions.length+']';
  const brew=output.actions.includes('brew');
  const row=document.createElement('details'),head=document.createElement('summary'),pre=document.createElement('pre');
  head.textContent=call+' → '+detail+(brew?' · brew ✓':'');
  head.classList.toggle('granted',brew);
  const isTool=name==='list_actions'||name==='execute';
  const path=isTool?(toolStatus==='nativeTools'?'WebMCP · Native':'WebMCP · Polyfill'):'Direct';
  const args=output.action?{action:output.action}:{};
  pre.textContent=JSON.stringify(isTool?{path,tool:name,input:args,result:output}:{path,...output},null,2);
  head.textContent=path+' · '+head.textContent;
  row.append(head,pre);
  $('calls').hidden=false;
  $('lastCall').textContent=call+' → '+(output.error||(brew?'brew ✓':output.state.phase));
  $('callRows').prepend(row);
  if($('callRows').children.length>40)$('callRows').lastChild.remove();
}
const tools=cremaTools({state,goal,busy:()=>agent,report:traceCall,apply:id=>{
  const who=agent?driver:'WebMCP';
  perform(id,who);
  message([who,id]);
}});
let toolStatus='checking';
function updatePath(){
  $('directPath').setAttribute('aria-pressed',String(!viaBrowser));
  $('webPath').setAttribute('aria-pressed',String(viaBrowser));
  $('directPath').disabled=agent;
  $('webPath').disabled=agent||!toolsReady;
  $('webPath').textContent=toolsReady?'WebMCP · '+(toolStatus==='nativeTools'?'Native':'Polyfill'):'WebMCP';
  $('webPath').classList.toggle('polyfill',toolStatus==='polyfillTools');
  $('pathHint').textContent=t(viaBrowser?(toolStatus==='polyfillTools'?'viaPolyfill':'viaBrowser')
    :toolsReady?'viaDirect':toolStatus==='checking'?'checking':'noBrowser');
  $('readTools').hidden=!toolsReady;
}
function observe(){
  updatePath();
  const screen=orderPage(state,goal);
  const view=tools.observe();
  $('observation').textContent=JSON.stringify(view,null,2);
  $('toolStatus').textContent=t(toolStatus);
  $('toolStatus').classList.toggle('native',toolStatus==='nativeTools');
  $('toolStatus').classList.toggle('polyfill',toolStatus==='polyfillTools');
  $('toolActions').replaceChildren();
  for(const id of view.actions){
    const button=document.createElement('button');
    button.type='button';button.textContent=id;button.title=t(id);
    button.onclick=()=>void tryTool(id);
    $('toolActions').append(button);
  }
  $('toolHint').textContent=t(view.agentBusy?'toolBusy':view.actions.length?'toolHint':'waitingCup');
  $('last').textContent=last||t('empty');
  $('prediction').hidden=driver!=='neural';
  if(driver!=='neural')return;
  const rows=rank(weights,screen,goal);
  $('predictionTitle').textContent=rows.length?t('nextChoice')+' · '+t(rows[0].id)
    :t(complete(state,goal)?'orderReady':state.phase==='heating'?'waitingHeat':'waitingCup');
  $('scores').replaceChildren();
  $('scores').scrollTop=0;
  // Display raw scores, including negative ones. These are not probabilities.
  for(const {id,score} of rows){
    const row=document.createElement('div'),name=document.createElement('span'),value=document.createElement('bdi');
    name.textContent=t(id);name.title=id;
    value.textContent=score.toFixed(2);value.dir='ltr';
    row.append(name,value);$('scores').append(row);
  }
}
function flash(text='hint',warn=false){
  clearTimeout(notice);
  hint=text;
  $('hint').classList.toggle('warn',warn);
  $('hint').textContent=render(text);
  if(text!=='hint')notice=window.setTimeout(()=>flash(),3400);
}
function message(text,error=false){
  note=text;
  $('message').textContent=render(text);$('message').classList.toggle('error',error);
}
function record(who,text){
  const row=document.createElement('li');
  const time=new Date().toLocaleTimeString('en-GB',{hour12:false});
  for(const tag of ['small','strong','em'])row.append(document.createElement(tag));
  const draw=()=>{
    row.children[0].textContent=t(who);
    row.children[1].textContent=render(text);
    row.children[2].textContent=time;
  };
  draw();events.unshift(draw);
  $('log').prepend(row);$('log').scrollTop=0;
  if(events.length>50){events.pop();$('log').lastChild.remove()}
  $('count').textContent=String(++history).padStart(2,'0');
}
function translate(code){
  setLanguage(code);
  document.documentElement.lang=language;
  document.documentElement.dir=language==='he'?'rtl':'ltr';
  $('language').value=language;
  document.title=t('title')+' — Mission Bound Labs';
  for(const el of document.querySelectorAll('[data-t]'))el.textContent=t(el.getAttribute('data-t'));
  $('closeSetup').setAttribute('aria-label',t('close'));
  for(const id of ['language','sound','data','reset','home','scene','weak','strong','less','more','close','milk','targetMilk','recipes']){
    const text=t(id==='recipes'?'drink':id==='targetMilk'?'milk':id);
    $(id).setAttribute('aria-label',text);
    if(id!=='scene')$(id).title=text;
  }
  for(const opt of $('target').options)opt.textContent=t('strength_'+opt.value);
  for(const btn of $('recipes').children){
    btn.querySelector('span').textContent=t('recipe'+btn.value);
    btn.querySelector('small').textContent=t('ml',btn.value);
  }
  $('message').textContent=render(note);$('hint').textContent=render(hint);
  for(const draw of events)draw();
  for(const draw of bubbles)draw();
  drawExamples();drawMove();
  soundIcon();scene?.translate();refresh();
}
/** @param {string} id @param {{ml:number,milk:string}} drink */
function preview(id,drink){
  const el=$(id),summary=drinkSummary(drink);
  el.querySelector('strong').textContent=keepUnits(summary.coffee);
  el.querySelector('small').textContent=keepUnits((drink.milk==='none'?'':'+ ')+summary.addition);
  el.querySelector('bdi').textContent=summary.total;
  return summary.total;
}
/** @param {string} text */
function keepUnits(text){return text.replace(/(\d) (?=\S+$)/,'$1\u00a0')}
function refresh(){
  const {phase,on,water,beans,cup,strength,ml}=state;
  const colors={off:'#8c928b',heating:'#d28c37',ready:'#368461',pouring:'#b1692d',frothing:'#ac8141'};
  $('status').textContent=cup==='full'?render(['done',unit(volume(state))]):t(phase);
  $('status').style.setProperty('--led',colors[phase]);
  const manualTotal=preview('manualDrink',state);
  const agentTotal=preview('agentDrink',goal);
  const filled=complete(state,goal);
  $('manualTitle').querySelector('span').textContent=t(agent?'machineTitle':'manualTitle');
  $('driver').hidden=!agent;
  $('driver').textContent=agent?t(actor()):'';
  const confirm=driver==='codex';
  $('orderHint').textContent=t(agent?'running':filled?'complete':confirm?'reviewRecipe':'draft');
  refreshConnection();refreshChat();
  const power=on?'power_off':'power_on';
  const items={power:[t(power),power],water:[t('ml',water),'fill_water'],beans:[t('g',beans),'add_beans'],
    cup:[t(cup==='full'?'collect':cup==='empty'?'remove':'place'),cupAction()],
    brew:[t(phase==='pouring'||phase==='frothing'?phase:'brew')+' · '+keepUnits(manualTotal),'brew']};
  for(const [id,[title,act]] of Object.entries(items)){
    const el=$(id);el.querySelector('span').textContent=title;
    el.title=t(act==='brew'?blocker(state)||act:act);el.setAttribute('aria-label',act==='brew'?title:t(act));
    el.disabled=agent||phase==='pouring'||phase==='frothing'||(act!=='brew'&&!available(state).includes(act));
    el.onclick=()=>manual(act)
  }
  $('power').classList.toggle('active',on);
  $('strength').textContent=t('strength_'+strength);$('size').textContent=t('ml',ml);
  for(const [key,n] of [['weak',strength-1],['strong',strength+1],['less',sizes[sizes.indexOf(ml)-1]],['more',sizes[sizes.indexOf(ml)+1]]]){
    const id=(key==='weak'||key==='strong'?'strength_':'size_')+n;
    $(key).disabled=agent||!available(state).includes(id);$(key).onclick=()=>manual(id)
  }
  $('target').disabled=agent;
  $('targetMilk').disabled=agent;
  $('milk').value=state.milk;
  $('milk').disabled=agent||!available(state).some(a=>a.startsWith('milk_'));
  const refill='refill_'+state.milk;
  $('refill').hidden=state.milk==='none';
  $('refill').disabled=agent||!available(state).includes(refill);
  $('refill').onclick=()=>manual(refill);
  $('refill').title=t(refill);
  $('refill').textContent=t('refill');
  $('stocks').setAttribute('aria-label',t('stocks'));
  for(const {key,cell,name,amount,bar} of gauges){
    const left=state.tanks[key];
    name.textContent=t(key);
    amount.textContent=t('ml',left);
    bar.value=left;
    cell.disabled=$('milk').disabled;
    cell.setAttribute('aria-label',t('milk_'+key)+' · '+amount.textContent);
    cell.setAttribute('aria-pressed',String(key===state.milk));
    cell.title=t(key===state.milk?'none':'milk_'+key);
    cell.classList.toggle('low',left<milkDose);
  }
  for(const key of ['milk','targetMilk']){
    for(const opt of $(key).options)opt.textContent=t(opt.value)+(opt.value==='none'?'':' +'+t('ml',milkDose))
  }
  for(const btn of $('recipes').children){
    btn.setAttribute('aria-pressed',String(+btn.value===goal.ml));btn.disabled=agent
  }
  for(const key of modes){
    $(key).setAttribute('aria-pressed',String(driver===key));$(key).disabled=agent||reading
  }
  $('cost').textContent=t(driver==='codex'?'cost':driver==='neural'?'neuralInfo':'offline');
  $('hand').classList.toggle('stop',agent);
  $('hand').disabled=reading||(!agent&&filled);
  const buttonLabel=filled?'inCup':confirm?'confirm':'hand';
  $('hand').querySelector('span').textContent=agent?t('take'):t(buttonLabel)+' · '+keepUnits(agentTotal);
  observe()
}
function perform(id,who){
  last=JSON.stringify({action:id},null,2);
  const before=id.startsWith('refill_')?state.tanks[state.milk]:undefined;
  try{execute(state,id,performance.now())}
  catch(e){observe();throw e}
  sound?.play(id,state.duration);
  const event=before===undefined?id:[id,unit('\u2066'+before+' → '+state.tanks[state.milk]+'\u2069')];
  record(who,event);scene?.highlight(id);flash([who,id]);refresh()
}
function manual(id){
  if(agent){flash('takeFirstControl',true);return}
  try{
    perform(id,'human');
    message(state.cup==='full'?'takeFirst':state.phase==='pouring'?['pouring',unit(volume(state))]:blocker(state)||'canBrew')
  }catch(e){flash(e.message,true);message(e.message,true);record('denied',e.message)}
}
function stop(note,error=false){
  tools.cancel();
  turn?.abort();turn=undefined;
  epoch++;clearTimeout(timer);agent=false;message(note,error);refresh()
}
function schedule(run,delay=1350){
  timer=window.setTimeout(()=>step(run),delay)
}
async function step(run){
  if(!agent||run!==epoch)return;
  const live=driver==='codex';
  if(state.duration){message(state.phase==='heating'?'waitingHeat':'waitingCup');schedule(run,200);return}
  let screen;
  let id;
  let browserCall=false;
  try{
    if(viaBrowser){
      browserCall=true;
      const result=await tools.invoke(context,location.origin,undefined,true);
      if(!agent||run!==epoch)return;
      screen={state:result.state,actions:result.actions};
      browserCall=false;
    }else{
      screen=orderPage(state,goal);
      traceCall('orderPage',screen);
    }
    if(complete(screen.state,goal)){
      flash('orderReady');stop(['orderReady',...label(),...(live?['calls',String(calls)]:[])]);
      return
    }
    if(calls>=liveLimit){stop('limit',true);return}
    // Give spectators a moment to read the available moves before the agent acts.
    if(!live){
      await new Promise(resolve=>setTimeout(resolve,750));
      if(!agent||run!==epoch)return;
    }
    calls++;
    let why='',seconds=0;
    if(live){
      if(!chooseMove)throw Error('err_notHere');
      message({key:'choosing',n:calls});
      const from=performance.now();
      showMove({menu:screen.actions,from});
      turn=new AbortController();
      const move=await chooseMove({state:screen.state,goal:{...goal},refused,lang:language},turn.signal);
      if(!agent||run!==epoch)return;
      ({action:id,why}=move);
      seconds=(performance.now()-from)/1000;
    }else if(driver==='neural')id=rank(weights,screen,goal)[0]?.id;
    else id=policy(screen,goal);
    if(!agent||run!==epoch)return;
    const allowed=!!id&&screen.actions.includes(id)&&orderPage(state,goal).actions.includes(id);
    showMove({menu:screen.actions,wanted:id??'?',why,allowed,seconds});
    if(!allowed){
      if(!live)throw Error('unavailable');
      // The model may ask for anything. The machine does nothing, and the model hears about it next time.
      refused=[...refused,id].slice(-10);
      last=JSON.stringify({action:id,refused:true},null,2);
      record('denied',{text:id});message(['denied',{text:id}],true);
      schedule(run,2400);
      return;
    }
    if(viaBrowser){
      browserCall=true;
      await tools.invoke(context,location.origin,id,true);
      if(!agent||run!==epoch)return;
    }else{
      perform(id,driver);message([driver,id]);
      traceCall('perform',{action:id,...orderPage(state,goal)});
    }
    schedule(run,live?1350:950)
  }catch(e){
    if(run===epoch){
      stop(browserCall?'routeFailed':live?(/^err_/.test(e.message)?e.message:'err_failed'):'unavailable',true);
      if(live&&!browserCall)void checkDriver();
    }
  }
}
$('directPath').onclick=()=>{if(!agent){viaBrowser=false;updatePath()}};
$('webPath').onclick=()=>{if(!agent&&toolsReady){viaBrowser=true;updatePath()}};
$('hand').onclick=()=>{
  if(agent){record('human','resumed');stop('takeover');return}
  if(driver==='codex'&&!ready){showSetup();return}
  if(complete(state,goal)){message('complete');return}
  begin();
};
function begin(){
  agent=true;calls=0;refused=[];
  record(driver,['orderName','recipe'+goal.ml]);message(['making',...label()]);refresh();schedule(++epoch,600)
}
for(const {ml,strength} of recipes){
  const button=document.createElement('button');button.value=String(ml);
  const h=Math.round(10+10*ml/sizes[sizes.length-1]),y=29-h;
  button.innerHTML='<svg viewBox="0 0 48 38" stroke="#274e43" stroke-width="1.7" stroke-linejoin="round"><path d="M34 '+(y+2)+'q13 -1 5 9l-6 2" fill="none"/><path d="M8 '+y+'h27l-2 '+(h-6)+'q-1 6-7 6h-9q-6 0-7-6Z" fill="#fffdf2"/><ellipse cx="21.5" cy="'+y+'" rx="13.5" ry="3.4" fill="#c6894e"/><ellipse cx="21.5" cy="'+y+'" rx="10" ry="2.1" fill="#75432b" stroke="none"/><path d="M4 31q19 5 37 0" fill="none"/></svg><span></span><small></small>';
  button.onclick=()=>{goal.ml=ml;goal.strength=strength;$('target').value=strength;refresh();message(['orderName',...label()])};
  $('recipes').append(button)
}
$('target').onchange=()=>{goal.strength=+$('target').value;refresh();message(['orderName',...label()])};
$('targetMilk').onchange=()=>{goal.milk=$('targetMilk').value;refresh();message(['orderName',...label()])};
$('milk').onchange=()=>manual('milk_'+$('milk').value);
for(const key of modes)$(key).onclick=()=>{
  if(agent||reading)return;
  if(key==='codex'&&!ready){showSetup();return}
  picked=true;driver=key;refresh();
};
$('reset').onclick=()=>{
  sound?.reset();events.length=0;
  clearChat();
  $('calls').hidden=true;$('callRows').replaceChildren();$('readAnswer').textContent='';
  Object.assign(state,initial());history=0;last='';$('log').replaceChildren();record('machine','initial');
  stop('start');flash('hint');scene?.home()
};
$('data').onclick=()=>{observe();$('inspect').showModal()};
$('close').onclick=()=>$('inspect').close();
$('home').onclick=()=>{scene?.home();flash('viewRestored')};
// ---- Codex on this computer. The page of the site has none, and says so. ------------------
const here=!!readOrder;
let ready=false,picked=false,copyState='',linkState=here?'checking':'err_notHere',checking=false,retry=0;
function refreshConnection(){
  $('link').textContent=t(ready?'codexReady':linkState==='checking'?'checking':'noModel');
  $('link').classList.toggle('ready',ready);
  $('probeHelp').textContent=t(here?'localHelp':'err_notHere');
  $('probeStatus').textContent=here&&!ready?t(linkState):'';
  $('copyNote').textContent=copyState?t(copyState):'';
  $('probe').hidden=!here;
  $('probe').disabled=checking;
  $('codex').classList.toggle('ready',ready);
  $('codex').title=t(ready?'codexReady':'connect');
  $('codex').setAttribute('aria-haspopup',ready?'false':'dialog');
}
async function checkDriver(){
  if(checking||agent||reading||!here)return;
  clearTimeout(retry);
  checking=true;refreshConnection();
  const {codex,why}=await canUseCodex();
  checking=false;
  if(agent||reading){refreshConnection();return}
  const requested=$('setup').open;
  ready=codex;
  linkState=codex?'codexReady':why??'err_failed';
  if(codex&&(requested||!picked))driver='codex';
  if(!codex&&driver==='codex')driver='local';
  if(codex&&requested)$('setup').close();
  refresh();
  if(!codex&&requested&&!document.hidden){
    retry=window.setTimeout(()=>{if($('setup').open&&!document.hidden)void checkDriver()},4000);
  }
}
function showSetup(){
  copyState='';
  refreshConnection();
  $('setup').showModal();
  void checkDriver();
}
function setupCompanion(){
  const text=$('setupText');
  text.value=setupPrompt;
  $('closeSetup').onclick=()=>$('setup').close();
  $('setup').onclose=()=>clearTimeout(retry);
  $('copySetup').onclick=async()=>{
    try{
      await navigator.clipboard.writeText(text.value);
      copyState='copied';
    }catch{
      text.focus();text.select();
      copyState='copyManual';
    }
    $('copyNote').textContent=t(copyState);
  };
  $('probe').onclick=checkDriver;
  const recheck=()=>{if(!document.hidden&&!ready)void checkDriver()};
  window.addEventListener('focus',recheck);
  document.addEventListener('visibilitychange',recheck);
  void checkDriver();
}

// ---- The chat. The model reads the words; the order that results is typed and checked. -----
/** Redraws every bubble when the language changes. @type {(()=>void)[]} */
const bubbles=[];
/** @type {string[]} */
let earlier=[];
/** @type {import('./chat.mjs').Goal|null} */
let lastGoal=null;
let reading=false,readingFrom=0,chatRound=0;
/** @param {'customer'|'model'|'machine'} who @param {(box:HTMLElement)=>void} fill */
function bubble(who,fill){
  const box=document.createElement('div');
  box.className='bubble '+who;
  const draw=()=>{
    box.replaceChildren();
    const name=document.createElement('small');
    name.textContent=t('who_'+who);
    box.append(name);
    fill(box);
  };
  draw();bubbles.push(draw);
  $('chatLog').hidden=false;
  $('chatLog').append(box);
  if(bubbles.length>30){bubbles.shift();$('chatLog').firstElementChild.remove()}
  $('chatLog').scrollTop=$('chatLog').scrollHeight;
}
/** @param {HTMLElement} box @param {string} text @param {string} [tag] */
function line(box,text,tag='p'){
  const el=document.createElement(tag);
  el.dir='auto';el.textContent=text;
  box.append(el);
  return el;
}
/** One row of what the model understood. @param {import('./chat.mjs').Row} row */
function wishRow({part,value,ok}){
  const raw=String(value);
  const text=part==='ml'?t('ml',raw):ok?t(part==='milk'?'milk_'+raw:'strength_'+raw):raw;
  const machine=ok?t('has'):part==='ml'?t('onlyMl',sizes.join(', ')):part==='strength'?t('onlyStrength'):
    part==='milk'?t('onlyMilk',milkTypes.slice(1).map(id=>t(id)).join(', ')):t('noField');
  return {name:t(part==='ml'?'size':part==='other'?'alsoAsked':part),text,machine};
}
/** @param {import('./driver.mjs').Wish} wish */
function wishBubble(wish){
  bubble('model',box=>{
    if(wish.reply)line(box,wish.reply);
    if(!wish.rows.length)return;
    const table=document.createElement('table'),head=table.createTHead().insertRow();
    for(const key of ['understood','machineHas']){
      const cell=document.createElement('th');cell.scope='col';cell.textContent=t(key);head.append(cell);
    }
    const body=table.createTBody();
    for(const row of wish.rows){
      const {name,text,machine}=wishRow(row),tr=body.insertRow();
      tr.className=row.ok?'ok':'no';
      const left=tr.insertCell(),what=document.createElement('small'),value=document.createElement('bdi');
      what.textContent=name+' ';value.textContent=text;left.append(what,value);
      tr.insertCell().textContent=(row.ok?'✓ ':'✗ ')+machine;
    }
    box.append(table);
  });
}
function goalText(g){return [t('recipe'+g.ml),t('ml',volume(g)),t('strength_'+g.strength),t('milk_'+g.milk)].join(' · ')}
function clearChat(){
  chatRound++;reading=false;earlier=[];lastGoal=null;
  bubbles.length=0;
  $('chatLog').replaceChildren();$('chatLog').hidden=true;$('examples').open=true;
  showMove(null);
}
function startOrder(g){
  if(agent||reading||!isGoal(g))return;
  Object.assign(goal,g);lastGoal={...g};
  $('target').value=String(goal.strength);$('targetMilk').value=goal.milk;
  // The finished cup of the previous order goes to its customer.
  if(state.cup==='full')perform('serve','human');
  begin();
}
async function sendOrder(){
  const text=$('chatText').value.trim();
  if(reading){turn?.abort();return}
  if(!here||!ready){showSetup();return}
  if(agent||!text||!readOrder)return;
  const round=chatRound;
  $('chatText').value='';$('examples').open=false;
  bubble('customer',box=>line(box,text));
  reading=true;readingFrom=performance.now();
  const control=turn=new AbortController();
  refresh();
  const ticking=window.setInterval(refreshChat,500);
  try{
    const wish=await readOrder({text,earlier,last:lastGoal},control.signal);
    if(round!==chatRound)return;
    reading=false;
    earlier=[...earlier,text].slice(-maxEarlier);
    record('codex',['readIn',{text:((performance.now()-readingFrom)/1000).toFixed(1)+' s'}]);
    wishBubble(wish);
    const g=wish.goal;
    if(!g||!isGoal(g)){
      bubble('machine',box=>line(box,t(wish.rows.length?'notAccepted':'noOrder')));
    }else if(wish.extra){
      let used=false;
      bubble('machine',box=>{
        line(box,t('canMake')+' '+goalText(g));
        if(used)return;
        const button=document.createElement('button');
        button.type='button';button.textContent=t('without');
        button.onclick=()=>{
          if(agent||reading)return;
          used=true;button.remove();startOrder(g);
        };
        box.append(button);
      });
    }else{
      bubble('machine',box=>line(box,t('accepted')+' '+goalText(g)));
      startOrder(g);
    }
  }catch(e){
    if(round!==chatRound)return;
    reading=false;
    const key=control.signal.aborted?'cancelled':/^err_/.test(e.message)?e.message:'err_failed';
    $('chatText').value||=text;
    bubble('machine',box=>line(box,t(key)));
    if(!control.signal.aborted&&key!=='err_busy')void checkDriver();
  }finally{
    clearInterval(ticking);
    if(round===chatRound&&!agent)turn=undefined;
    refresh();
  }
}
function refreshChat(){
  $('chatText').placeholder=t('placeholder');
  $('chatText').disabled=agent||reading;
  $('chatSend').disabled=agent;
  $('chatSend').textContent=t(reading?'cancel':here&&!ready&&linkState!=='checking'?'connectShort':here?'send':'howToRun');
  $('chatNote').textContent=reading?t('reading',Math.floor((performance.now()-readingFrom)/1000)):
    agent?t('running'):!here?t('err_notHere'):ready||linkState==='checking'?'':t(linkState);
  for(const b of $('chatLog').querySelectorAll('button'))b.disabled=agent||reading;
  for(const b of $('exampleList').children)b.disabled=agent||reading;
}
function drawExamples(){
  $('exampleList').replaceChildren();
  for(const key of ['example1','example2','example3']){
    const b=document.createElement('button');
    b.type='button';b.textContent=t(key);
    b.onclick=()=>{$('chatText').value=t(key);$('chatText').focus()};
    $('exampleList').append(b);
  }
}
$('chatForm').onsubmit=e=>{e.preventDefault();void sendOrder()};
$('chatText').maxLength=maxText;
$('chatText').onkeydown=e=>{
  if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();void sendOrder()}
};
/** What the actor asked for beside what the machine offered at that moment.
 * @type {{menu:string[],from?:number,wanted?:string,why?:string,allowed?:boolean,seconds?:number}|null} */
let shown=null;
function showMove(value){shown=value;drawMove()}
function drawMove(){
  $('move').hidden=!shown;
  if(!shown)return;
  const {menu,wanted,why,allowed,seconds}=shown;
  $('move').classList.toggle('refused',allowed===false);
  $('mover').textContent=t(driver)+' · '+t(wanted===undefined?'thinking':'wants');
  $('wanted').textContent=wanted??'';
  $('why').textContent=why?'“'+why+'”':'';
  $('moveVerdict').textContent=wanted===undefined?'':t(allowed?'moveAllowed':'moveRefused')+(seconds?' · '+seconds.toFixed(1)+' s':'');
  $('menu').replaceChildren(...menu.map(id=>{
    const chip=document.createElement('code');
    chip.textContent=id;chip.title=t(id);
    chip.classList.toggle('chosen',allowed===true&&id===wanted);
    return chip;
  }));
}
let preferred='en';
try{preferred=localStorage.getItem('crema-chat-language')||preferred}catch{}
const requested=new URLSearchParams(location.search).get('lang');
translate(languages.includes(requested)?requested:preferred);
$('language').onchange=()=>{
  translate($('language').value);
  try{localStorage.setItem('crema-chat-language',language)}catch{}
  const url=new URL(location.href);url.searchParams.set('lang',language);
  window.history.replaceState(null,'',url);
};
$('reset').click();
setupCompanion();
const browserContext=/** @type {any} */(document).modelContext;
const context=browserContext??pagePolyfill(location.origin);
const registration=registerCrema(context,tools).then(status=>{
  toolStatus=status;
  toolsReady=['nativeTools','polyfillTools'].includes(status)&&typeof context.getTools==='function'&&typeof context.executeTool==='function';
  if(toolsReady&&!agent&&new URLSearchParams(location.search).get('via')==='webmcp')viaBrowser=true;
  observe();
});
browserContext?.waitForToolsUntil?.(registration);

// Teach the same steps without requiring an extension or a model.
$('readTools').onclick=()=>void tryTool();
async function tryTool(id=undefined){
  $('readAnswer').textContent='';
  if(toolsReady){
    try{
      const result=await tools.invoke(context,location.origin,id);
      if(!id)$('readAnswer').textContent=t('readResult',result.actions.length);
    }catch{
      // Never replay a failed browser invocation through the local fallback.
      observe();$('toolHint').textContent=t('toolFailed');
    }
  }else{
    if(!agent&&tools.observe().actions.includes(id))manual(id);
  }
}
function tick(now){
  if(update(state,now)){
    const ready=state.cup==='full';
    const froth=state.phase==='frothing';
    if(froth)sound?.play('frothing',state.duration);
    const text=ready?['done','recipe'+state.ml,'milk_'+state.milk,unit(volume(state))]:froth?['milk_'+state.milk,unit(milkDose)]:'heated';
    record('machine',text);flash(text);refresh();
    if(!agent)message(ready?'enjoy':blocker(state)||'canBrew')
  }
  const t=state.duration?Math.min(1,(now-state.since)/state.duration):0;
  $('progress').firstElementChild.style.width=(t*100)+'%';
  scene?.draw(state,t,now);requestAnimationFrame(tick)
}
requestAnimationFrame(tick);
try{
  scene=await createScene($('scene'),state,manual,flash);
  scene.translate();$('loading').hidden=true;
}catch(e){console.error(e);$('loading').dataset.t='no3d';$('loading').textContent=t('no3d')}
