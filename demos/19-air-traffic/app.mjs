// @ts-check
import {say} from './lang.mjs';
import {scenario,routes,duration} from './world.mjs';
import {createMatch,respond,menu,stats,timeout,titles} from './engine.mjs';
import {draw,colors} from './radar.mjs';
/** @typedef {import('./engine.mjs').Sector} Sector */
/** @param {string} id @returns {any} */
const $=id=>document.getElementById(id);
const clock=(n=0)=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(Math.floor(n%60)).padStart(2,'0');
const views=titles.map((title,i)=>{
  const panel=$('board').content.firstElementChild.cloneNode(true);
  panel.style.setProperty('--accent',colors[i]);
  panel.querySelector('h2').textContent='0'+(i+1)+'　'+title;
  const canvas=panel.querySelector('canvas');
  canvas.setAttribute('aria-label',title);
  $('boards').append(panel);
  const event=panel.querySelector('.event'),queue=panel.querySelector('.queue'),values=panel.querySelectorAll('.scores b');
  /** @param {Sector} s */
  function paint(s){
    const result=stats(s,day),e=s.events.at(-1);
    queue.textContent=say('Waiting ','Ждут ')+result.waiting;
    const hit=s.incidents.find(h=>h.time<=s.now&&s.now-h.time<3);
    const last=e&&s.now-e.t<5;
    event.dataset.tone=hit?'hit':last?e.kind:'';
    event.textContent=hit?'⚠ '+hit.id+' · '+hit.other+say(' · violation',' · нарушение'):s.pending?say('Waiting for you · ','Ждёт вас · ')+s.pending.path.id+' / '+s.pending.reason:
      last?e.msg:result.exited===day.tickets.length?say('All flights have exited','Все рейсы вышли'):s.next>result.exited?say('In the sector · ','В секторе · ')+(s.next-result.exited):say('Waiting for entry','Ожидание входа');
    const numbers=[result.exited,result.delay.toFixed(1).replace('.',say('.',','))+say(' s',' с'),result.violations,i>=2?result.blocks:'—'];
    numbers.forEach((n,j)=>values[j].textContent=n);
    values[2].classList.toggle('alert',result.violations>0);
  }
  return {canvas,paint};
});
let day=scenario(2),match=createMatch(day),playing=true,time=0,lastDraw=0;
let first=0,until=0;
/** @type {Map<number,{id:string,lane:number}>} */
const answers=new Map();
const buttons=[...routes,say('Wait 4 s','Ждать 4 с')].map((name,i)=>{
  const b=document.createElement('button');b.textContent=name;
  b.onclick=()=>{
    const s=match.sectors[3],id=s.pending?.path.id;
    if(!id)return;
    const lane=i===3?-1:i;
    respond(s,day,id,lane);
    for(const moment of answers.keys())if(moment>=s.now)answers.delete(moment);
    answers.set(s.now,{id,lane});
    // Only the fourth sector changes. A manual route may change the end time.
    refresh();drawAll();
  };
  $('choices').append(b);return b;
});
function trace(){
  if(!$('log').open)return;
  const rows=match.sectors.flatMap(s=>[
    ...s.events.map(e=>({t:e.t,msg:e.msg,i:s.mode})),
    ...s.incidents.filter(h=>h.time<=s.now).map(h=>({t:Math.ceil(h.time),msg:say('Violation · ','Нарушение · ')+h.id+' / '+h.other,i:s.mode}))
  ]).sort((a,b)=>b.t-a.t);
  $('events').replaceChildren(...rows.map(({t,msg,i})=>{
    const row=document.createElement('div'),jump=document.createElement('button'),name=document.createElement('strong');
    jump.textContent=clock(t);jump.onclick=()=>{seek(t);$('play').scrollIntoView({block:'start'})};
    name.style.color=colors[i];name.textContent='0'+(i+1);
    row.append(jump,name,msg);return row;
  }));
}
function refresh(){
  const s=match.sectors[3],n=s.now,p=s.pending;
  const over=match.finished();
  if(over){playing=false;until=n}
  if(!over&&n>=until)until=n+duration;
  $('time').max=until;$('time').value=n;
  $('clock').textContent=clock(n);
  $('play').textContent=over?say('↺ Replay','↺ Повтор'):playing?say('Ⅱ Pause','Ⅱ Пауза'):say('▶ Start','▶ Старт');
  $('step').disabled=over;
  $('arrival').textContent=say('Requests ','Заявки ')+day.tickets.filter(f=>f.at<=n).length+' / '+day.tickets.length;
  $('fork').textContent=say('To first difference · ','К расхождению · ')+clock(first);
  $('choices').hidden=!p;$('handoff').classList.toggle('ask',!!p);
  const prompt=$('prompt');
  if(p){
    prompt.textContent='04 · '+p.path.id+' · '+p.reason+say(' · time to answer ',' · на ответ ')+(timeout+p.at-n)+say(' s',' с');
    const options=menu(s,day);
    for(const [i,o] of options.entries()){
      buttons[i].disabled=!!o.blocked;buttons[i].title=o.blocked||say('Allow entry via ','Разрешить вход через ')+routes[i].toLowerCase();
    }
  }else{
    const weather=day.storms.filter(st=>st.from<=n&&st.to>=n).length;
    prompt.textContent=over?say('The run is over. Compare delays and violations.','Прогон завершён. Сравни задержки и нарушения.'):
      s.events.at(-1)?.kind==='human'&&n-(s.events.at(-1)?.t??0)<4?say('04 · Decision made. ','04 · Решение принято. ')+(playing?'':say('Press “Start” to continue.','Нажми «Старт», чтобы продолжить.')):
      say('04 · When the kernel refuses, you choose the route.','04 · При отказе ядра маршрут выбираешь ты.')+(weather?say(' Storm zones: ',' Грозовых зон — ')+weather+'.':'');
  }
  $('answers').textContent=say('Your decisions ','Ваших решений ')+s.answers+say(' · unanswered ',' · без ответа ')+s.timeouts;
  $('undo').hidden=!s.answers;
  match.sectors.forEach((v,i)=>views[i].paint(v));
  trace();
}
function drawAll(){match.sectors.forEach((s,i)=>draw(views[i].canvas,s,day.storms,time))}
function move(target=0,manual=false){
  if(target<match.sectors[0].now)match=createMatch(day);
  const s=match.sectors[3],from=s.now;
  while(s.now<Math.floor(target)&&!match.finished()){
    match.advance();
    const saved=answers.get(s.now);
    if(saved)respond(s,day,saved.id,saved.lane);
    if(!manual&&s.pending?.at===s.now&&$('auto').checked){playing=false;target=s.now;break}
  }
  time=match.finished()?s.now:target;
  if(manual||from!==s.now)refresh();
  drawAll();
}
function seek(t=0){playing=false;move(t,true)}
function restart(){
  day=scenario(Number($('scenario').value));
  answers.clear();match=createMatch(day);time=0;playing=true;
  // Calibrate the scrubber and find the first distinct decision with no answers.
  // The preview is never passed to a controller.
  const preview=createMatch(day);first=0;
  while(!preview.finished()){
    preview.advance();
    if(!first&&new Set(preview.sectors.map(s=>s.events.at(-1)?.msg)).size>1)first=preview.sectors[0].now;
  }
  until=preview.sectors[0].now;
  refresh();drawAll();
}
$('time').oninput=()=>seek(Number($('time').value));
$('reset').onclick=$('scenario').onchange=restart;
$('step').onclick=()=>seek(Math.floor(time)+1);
$('fork').onclick=()=>seek(first);
$('undo').onclick=()=>{
  const last=Math.max(...[...answers.keys()].filter(t=>t<=match.sectors[3].now));
  if(!Number.isFinite(last))return;
  for(const t of answers.keys())if(t>=last)answers.delete(t);
  match=createMatch(day);
  seek(last);
};
$('log').ontoggle=trace;
$('play').onclick=()=>{
  if(match.finished())return restart();
  playing=!playing;refresh();
};
$('intro').onclick=()=>{playing=false;refresh();$('help').showModal()};
function frame(ts=0){
  if(!playing||document.hidden)lastDraw=ts;
  else if(ts-lastDraw>=30){
    move(time+Math.min(.2,(ts-lastDraw)/1000)*Number($('speed').value));
    lastDraw=ts;
  }
  requestAnimationFrame(frame);
}
window.addEventListener('resize',drawAll);
restart();requestAnimationFrame(frame);
