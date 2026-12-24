// @ts-check
import {say} from './lang.mjs';
import {schedule,openShop,step,done,recipes} from './cafe.mjs';
import net from './cafe-weights.json' with {type:'json'};
import {storefront} from './cafe-art.mjs';
/** @typedef {import('./cafe.mjs').Shop} Shop */
/** @param {string} id @returns {any} */
const $=id=>document.getElementById(id);
const names=[say('Algorithm · in order','Алгоритм · по очереди'),say('Neural network','Нейросеть')];
const actions={coffee:say('Making coffee','Готовит кофе'),oven:say('Warming a croissant','Греет круассан'),serve:say('Serving an order','Выдаёт заказ')};
const views=names.map((name,i)=>{
  const el=$('shop').content.firstElementChild.cloneNode(true);
  $('shops').append(el);
  el.querySelector('h2').textContent=name;
  const canvas=el.querySelector('canvas');
  canvas.setAttribute('aria-label',name);
  const draw=storefront(canvas,i===1);
  const metrics=el.querySelectorAll('.metrics b');
  const [action,info]=el.querySelectorAll('.choice span');
  const queue=el.querySelector('.queue');
  /** @param {Shop} shop */
  function stats(shop){
    const job=shop.job;
    queue.textContent=say('In the queue · ','В очереди · ')+shop.queue.length;
    metrics[0].textContent=shop.served;
    metrics[1].textContent=shop.lost;
    metrics[2].textContent=shop.served?Math.round(shop.wait/shop.served)+say(' s',' с'):'—';
    metrics[3].textContent=shop.money+' ₪';
    action.textContent=done(shop,tickets)?say('Shift over','Смена окончена'):job?actions[job.kind]+say(' · #',' · №')+job.id:shop.queue.length?say('Waiting for the appliances','Ждёт приготовления'):say('Waiting for guests','Ждёт гостей');
    info.textContent=job&&!done(shop,tickets)?recipes[tickets[job.id-1].recipe].name:'';
  }
  return {draw,stats};
});
const clock=(t=0)=>String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0');
let tickets=schedule(1),now=0,playing=true,previous=0,last=-1;
/** @type {Shop[][]} */
let frames=[];
let fork=-1;
const tasks={coffee:say('starts the coffee machine','запускает кофемашину'),oven:say('puts a pastry in the oven','ставит выпечку в печь'),serve:say('goes to serve','идёт на выдачу')};
function jumpTo(second=0){
  playing=false;advance(second);controls();
  $('play').focus({preventScroll:true});
  $('play').closest('div').scrollIntoView({block:'start'});
}
/** @param {Shop[]} pair */
function ended(pair){return pair.every(shop=>done(shop,tickets))}
/** @param {number} target */
function advance(target){
  while(frames.length<=Math.floor(target)){
    const prev=frames.at(-1);
    if(prev&&ended(prev))break;
    const pair=prev?structuredClone(prev):[openShop(),openShop()];
    step(pair[0],tickets,null);
    step(pair[1],tickets,net);
    const a=pair[0].job,b=pair[1].job;
    if(fork<0&&a&&b&&(a.kind!==b.kind||a.id!==b.id)){
      fork=pair[0].now;
      $('jump').textContent=say('First difference · ','Первое расхождение · ')+clock(fork);
      $('difference').textContent=say('The algorithm ','Алгоритм ')+tasks[a.kind]+say(' (#',' (№')+a.id+say('). The neural network ','). Нейросеть ')+tasks[b.kind]+say(' (#',' (№')+b.id+').';
    }
    frames.push(pair);
  }
  const latest=frames.length-1;
  if(ended(frames[latest]))$('time').max=latest;
  now=Math.min(target,Number($('time').max));
  const tick=Math.floor(now);
  const pair=frames[tick];
  if(ended(pair))playing=false;
  if(last!==tick){
    last=tick;
    paintStats(pair);
  }
  $('fork').hidden=fork<0||tick<fork;
  for(const [i,v] of views.entries())v.draw(pair[i],now-tick);
}
/** @param {Shop} shop @param {number} id */
function status(shop,id){
  const g=shop.guests[id-1],j=shop.job;
  const wait=(g.end<0?shop.now:g.end)-g.ticket.at;
  const label=g.status==='lost'?say('Left','Ушёл'):g.status==='served'?say('Served','Выдано'):
    j?.id===id?actions[j.kind]:g.coffee&&g.oven?say('Ready','Готово'):
    shop.coffee?.id===id&&shop.oven?.id===id?say('Coffee and oven','Кофе и печь'):shop.coffee?.id===id?say('Coffee machine','Кофемашина'):shop.oven?.id===id?say('Oven','Печь'):say('Waiting','Ждёт');
  return label+' · '+wait+say(' s',' с');
}
function controls(){
  const over=ended(frames[Math.floor(now)]);
  $('play').textContent=over?say('↺ Replay','↺ Повтор'):playing?say('Ⅱ Pause','Ⅱ Пауза'):say('▶ Start','▶ Старт');
  $('step').disabled=over;
}
/** @param {Shop[]} pair */
function paintStats(pair){
  const [a,b]=pair;
  $('clock').textContent=clock(last);
  $('time').value=last;
  $('arrivals').textContent=say('Arrived ','Пришли ')+a.guests.length+say(' of ',' из ')+tickets.length;
  const latest=a.guests.at(-1)?.ticket;
  $('newest').textContent=latest?say('#','№')+latest.id+' · '+recipes[latest.recipe].name:'';
  views.forEach((v,i)=>v.stats(pair[i]));
  $('result').hidden=!ended(pair);
  if(ended(pair)){
    const diff=a.served-b.served||b.wait-a.wait;
    $('winner').textContent=diff>0?say('The algorithm won','Победил алгоритм'):diff<0?say('The neural network won','Победила нейросеть'):say('A draw','Ничья');
    $('summary').textContent=say('Guests served: ','Обслужено гостей — ')+a.served+say(' and ',' и ')+b.served+say(' of ',' из ')+tickets.length+'. '+(a.served===b.served?say('With an equal score, the shorter wait wins.','При равном счёте сравниваем ожидание.'):say('Whoever serves more guests wins.','Выигрывает тот, кто обслужил больше гостей.'));
  }
  const tbody=$('orders');
  while(tbody.rows.length>a.guests.length)tbody.deleteRow(0);
  for(let id=tbody.rows.length+1;id<=a.guests.length;id++){
    const t=tickets[id-1],row=tbody.insertRow(0),button=document.createElement('button');
    button.textContent=clock(t.at);
    button.onclick=()=>jumpTo(t.at);
    row.insertCell().append(button);
    row.insertCell().textContent=say('#','№')+id+' · '+recipes[t.recipe].name;
    row.insertCell();row.insertCell();
  }
  for(let i=0;i<a.guests.length;i++){
    const id=a.guests.length-i;
    for(let k=0;k<2;k++){
      const cell=tbody.rows[i].cells[k+2],shop=pair[k];
      const state=shop.guests[id-1].status;
      if(state!=='waiting'&&cell.className===state)continue;
      cell.className=state;cell.textContent=status(shop,id);
    }
  }
  controls();
}
function restart(){
  tickets=schedule(Number($('seed').value),Number($('flow').value));
  $('time').max=Math.max(...tickets.map(t=>t.until));
  frames=[];last=-1;fork=-1;playing=true;
  $('orders').replaceChildren();advance(0);
}
$('replay').onclick=$('again').onclick=$('seed').onchange=$('flow').onchange=restart;
$('jump').onclick=()=>jumpTo(fork);
$('play').onclick=()=>{
  if(ended(frames[Math.floor(now)]))return restart();
  playing=!playing;controls();
};
$('step').onclick=()=>{playing=false;advance(Math.floor(now)+1);controls()};
$('time').oninput=()=>{playing=false;advance(Number($('time').value));controls()};
function tick(ts=0){
  if(playing&&!document.hidden)advance(now+Math.min(.15,(ts-previous)/1000)*Number($('speed').value));
  previous=ts;
  requestAnimationFrame(tick);
}
restart();requestAnimationFrame(tick);
