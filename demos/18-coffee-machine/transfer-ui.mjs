// @ts-check
import {russian,say} from './lang.mjs';
import {base,fit,heldOut,example,modes,run,wins,liveCourse,inspectEleven} from './transfer-core.mjs';
import {initial,execute,update,milkDose,sizes} from './machine.mjs';
import {setLanguage,t} from './i18n.mjs';
import {createScene} from './scene.mjs';
setLanguage(russian?'ru':'en');
/** @param {string} id @returns {any} */
const $=id=>document.getElementById(id);
const labels=new Map([
  ['base',[say('Barista from machine A','Бариста с машины A'),say('It already knows how to make coffee. Nobody has shown it yet what is special about machine B.','Он уже умеет готовить кофе. Особенности машины B ему ещё никто не показывал.')]],
  ['adapter',[say('With the adapter','С адаптером'),say('Only four extra neurons learn. Turn them off to get the original barista back.','Учатся только четыре дополнительных нейрона. Отключи их, чтобы вернуть исходного бариста.')]],
  ['full',[say('Fine-tuning the whole network','Дообучение всей сети'),say('The teacher demonstrates the work on B. All 12 neurons of the original barista may change.','Учитель показывает работу на B. Все 12 нейронов исходного бариста могут измениться.')]],
  ['scratch',[say('From scratch','С нуля'),say('The barista starts with random weights and sees only the lessons on B.','Бариста начинает со случайных весов и видит только уроки на B.')]]
]);
const s=initial();
let locked=true,mode='adapter',index=0,playing=false,next=0;
let trial=run(example,locked,base);
/** @type {Awaited<ReturnType<typeof createScene>>|undefined} */
let scene;
$('recipe').textContent=say('Order · ','Заказ · ')+example.goal.ml+say(' ml of coffee + ',' мл кофе + ')+milkDose+say(' ml of oat milk',' мл овсяного молока');
function show(){
  const done=index===trial.trace.length&&!s.duration;
  $('tank').textContent=say('Water · ','Вода · ')+s.water+say(' ml',' мл');
  $('tank').classList.toggle('empty',!s.water);
  $('counter').textContent=(locked?'B':'A')+say('　·　Step ','　·　Шаг ')+index+' / 10';
  $('action').textContent=done?(trial.success?say('Order complete','Заказ выполнен'):say('Order not ready','Заказ не готов')):index?t(trial.trace[index-1]):say('The tank is empty. Where do we start?','Бак пуст. С чего начнём?');
  $('reason').textContent=done?(trial.success?say('The cup holds ','В чашке ')+(example.goal.ml+milkDose)+say(' ml.',' мл.'):say('The barista did not manage it in ten steps. Look at the sequence of actions.','За десять шагов бариста не справился. Посмотри на последовательность действий.')):
    locked&&s.on&&!s.water?say('The tank is locked. To refill the water, the power has to go off.','Бак заблокирован. Чтобы долить воду, придётся выключить питание.'):
    s.phase==='pouring'?say('Coffee is pouring into the cup.','Кофе льётся в чашку.'):s.phase==='frothing'?say('Adding the milk.','Добавляем молоко.'):
    s.water?say('There is enough water.','Воды достаточно.'):locked?say('Water can be refilled before switching on.','Воду можно долить до включения.'):say('On this machine water can also be refilled after switching on.','На этой машине воду можно долить и после включения.');
  $('play').textContent=playing?say('Ⅱ Pause','Ⅱ Пауза'):done?say('▶ Again','▶ Ещё раз'):say('▶ Watch','▶ Смотреть');
  $('log').textContent=trial.trace.slice(0,index).map(id=>t(id)).join(' → ');
}
function reset(){
  playing=false;index=0;next=0;
  Object.assign(s,initial(),{water:example.water});
  trial=run(example,locked,mode==='base'?base:points[cursor].models.get(mode));
  scene?.highlight('');show();
}
/** @param {number} now */
function advance(now){
  if(index===trial.trace.length)return;
  const id=trial.trace[index++];
  execute(s,id,now);scene?.highlight(id);
}
const series=[
  {id:'full',name:say('Whole network','Вся сеть'),color:'#007565',dash:'',width:5},
  {id:'adapter',name:say('Adapter','Адаптер'),color:'#be500c',dash:'9 5',width:3.5},
  {id:'scratch',name:say('From scratch','С нуля'),color:'#6652c8',dash:'2 5',width:3}
];
const baseline=[false,true].map(b=>wins(base,heldOut,b));
/** @param {ReturnType<typeof liveCourse>['start']} point */
function evaluate(point){
  const scores=[false,true].map(b=>new Map([...point.models].map(([id,net])=>[id,wins(net,heldOut,b)])));
  return {...point,scores};
}
/** @type {ReturnType<typeof evaluate>[]} */
let points=[];
let cursor=0,limit=32,live=true,learning=false,due=0;
/** @type {ReturnType<typeof liveCourse>} */
let course;
const plot=$('plot');
const cards=new Map();
for(const {id,name} of series){
  const button=document.createElement('button'),key=document.createElement('i'),title=document.createElement('span');
  key.className=id;title.append(key,name);
  button.append(title,document.createElement('b'));
  button.onclick=()=>{mode=id;compare()};
  cards.set(id,button);$('list').append(button);
}
/** @param {number} i @param {string} id */
function score(i,id){return points[i].scores[Number(locked)].get(id)??0}
function chart(){
  if(!live||!points.length)return;
  const width=plot.clientWidth,height=plot.clientHeight;
  if(width<60||height<60)return;
  const x=(i=0)=>35+(width-56)*i/limit;
  const y=(v=0)=>height-26-(height-40)*v/heldOut.length;
  const layers=[];
  for(let n=0;n<=4;n++){
    const v=heldOut.length*n/4,i=limit*n/4;
    layers.push('<path d="M35 '+y(v)+' H'+x(limit)+'" stroke="#d9ded7"/>',
      '<text x="24" y="'+(y(v)+4)+'" text-anchor="end">'+v+'</text>',
      '<text x="'+x(i)+'" y="'+(height-5)+'" text-anchor="middle">'+i+'</text>');
  }
  layers.push('<path d="M'+x(cursor)+' 6 V'+y()+'" stroke="#53675e" stroke-dasharray="3 3"/>');
  for(const {id,color,dash,width:weight} of series){
    const path=points.map((_,i)=>x(i)+','+y(score(i,id))).join(' ');
    const line='<polyline points="'+path+'" fill="none" stroke-linejoin="round" stroke-dasharray="'+dash+'"';
    if(dash)layers.push(line+' stroke="#fffefa" stroke-width="'+(weight+1.3)+'"/>');
    layers.push(line+' stroke="'+color+'" stroke-width="'+weight+'"/>');
  }
  // Nested markers keep tied scores visible at their exact coordinates.
  for(const {id,color} of series){
    const shape=id==='full'?'<circle r="9"/>':id==='adapter'?'<rect x="-6" y="-6" width="12" height="12"/>':'<path d="M0 -5 L5 4 H-5 Z"/>';
    layers.push('<g transform="translate('+x(cursor)+' '+y(score(cursor,id))+')" fill="'+color+'" stroke="white">'+shape+'</g>');
  }
  plot.innerHTML='<g fill="#53675e" font-size="12">'+layers.join('')+'</g>';
}
new ResizeObserver(chart).observe(plot);
function controls(){
  $('learn').textContent=learning?say('Ⅱ Pause','Ⅱ Пауза'):cursor===limit?say('↻ Restart','↻ Заново'):cursor?say('▶ Continue','▶ Дальше'):say('▶ Train','▶ Обучать');
  $('one').disabled=cursor===limit;
}
function pause(){learning=false;controls()}
function compare(){
  $('a').setAttribute('aria-pressed',String(!locked));
  $('b').setAttribute('aria-pressed',String(locked));
  const point=points[cursor];
  for(const [id,button] of cards){
    button.setAttribute('aria-pressed',String(mode===id));
    button.lastChild.textContent=score(cursor,id)+' / '+heldOut.length;
  }
  $('base').setAttribute('aria-pressed',String(mode==='base'));
  $('base').textContent=say('No lessons · ','Без уроков · ')+baseline[Number(locked)]+'/'+heldOut.length;
  const [name,description]=labels.get(mode)??[];
  $('watching').textContent=name;
  $('explain').textContent=description;
  $('toggle').textContent=mode==='adapter'?say('Turn the adapter off','Отключить адаптер'):say('Turn the adapter on','Включить адаптер');
  $('toggle').hidden=!['base','adapter'].includes(mode);
  $('progress').textContent=live?(cursor<points.length-1?say('Replay · ','Повтор · '):say('Lesson ','Урок '))+cursor+' / '+limit:say('Orders · ','Заказов · ')+limit;
  if(live){
    $('timeline').value=cursor;
    const order=point.order;
    $('lesson').textContent=order?say('#','№ ')+cursor+' · '+order.goal.ml+say(' ml · ',' мл · ')+t('milk_'+order.goal.milk)+' · '+t('strength_'+order.goal.strength)+' · '+(order.water?say('water in the tank','есть вода'):say('empty tank','пустой бак'))+' · '+(order.on?say('on','вкл.'):say('off','выкл.')):points.length>1?say('The starting state, before training.','Исходное состояние до обучения.'):say('Before the first lesson. Press “Train” or add one order.','До первого урока. Нажми «Обучать» или добавь один заказ.');
    chart();controls();
  }
  reset();
}
function train(){
  pause();cursor=0;limit=Number($('count').value);
  const seed=Number($('seed').value);
  live=$('method').value==='live';$('live').hidden=!live;
  $('timeline').max=limit;
  if(live){
    course=liveCourse(seed);
    points=[evaluate(course.start)];
  }else{
    const models=new Map(modes.map(id=>[id,fit(id,limit,seed)]));
    points=[evaluate({models,count:limit,order:null})];
  }
  compare();
}
function lesson(){
  if(cursor===limit)return;
  if(cursor===points.length-1)points.push(evaluate(course.step()));
  cursor++;
  if(cursor===limit)learning=false;
  compare();
  due=performance.now()+Number($('speed').value);
}
/** @param {number} i */
function seek(i){
  pause();cursor=Math.max(0,Math.min(points.length-1,i));compare();
}
$('timeline').oninput=()=>seek(Number($('timeline').value));
plot.onclick=(/** @type {MouseEvent} */ e)=>seek(Math.round(limit*(e.clientX-plot.getBoundingClientRect().left-35)/(plot.clientWidth-56)));
$('learn').onclick=()=>{
  if(learning)return pause();
  if(cursor===limit)train();
  playing=false;learning=true;lesson();
};
$('one').onclick=()=>{pause();lesson()};
$('speed').onchange=()=>{due=performance.now()+Number($('speed').value)};
$('restart').onclick=$('method').onchange=$('count').onchange=$('seed').onchange=train;
$('base').onclick=()=>{mode='base';compare()};
$('a').onclick=()=>{locked=false;compare()};
$('b').onclick=()=>{locked=true;compare()};
$('toggle').onclick=()=>{mode=mode==='adapter'?'base':'adapter';compare()};
$('reset').onclick=reset;
$('step').onclick=()=>{
  pause();
  playing=false;
  while(s.duration)update(s,s.since+s.duration);
  if(index===trial.trace.length)reset();
  advance(0);
  while(s.duration)update(s,s.since+s.duration);
  show();
};
let previous=0,clock=0;
$('play').onclick=()=>{
  pause();
  if(index===trial.trace.length&&!s.duration)reset();
  playing=!playing;next=clock;show();
};
/** @param {number} now */
function tick(now){
  if(learning&&now>=due)lesson();
  if(playing){
    clock+=Math.min(100,now-previous);
    if(s.duration){
      if(update(s,clock*3))show();
    }else if(clock>=next){
      if(index===trial.trace.length)playing=false;
      else advance(clock*3);
      next=clock+950;show();
    }
    if(index===trial.trace.length&&!s.duration){playing=false;show()}
  }
  previous=now;
  scene?.draw(s,s.duration?(clock*3-s.since)/s.duration:0,now);
  requestAnimationFrame(tick);
}
train();
createScene($('scene'),s,()=>{},()=>{}).then(view=>{scene=view}).catch(()=>{
  $('notice').textContent=say('3D is unavailable. You can still follow the steps and the water level.','3D недоступно. Можно следить за шагами и уровнем воды.');
  $('scene').hidden=true;
});
requestAnimationFrame(tick);

// A fixed case study. Do not change the current user's seed, graph or weights.
function setupCase(){
  if(sizes.join(',')!=='40,80,110,120'||initial().ml!==40||heldOut.length!==48)return;
  const dialog=$('caseView');
  /** @type {Map<boolean,ReturnType<typeof inspectEleven>>} */
  const cache=new Map();
  let alternate=false,selected=11,pass=8,help=false;
  /** @param {string} target @param {string[]} trace */
  function steps(target,trace){
    const row=$(target);row.replaceChildren();
    for(const id of trace){
      if(row.childNodes.length)row.append('→');
      const pill=document.createElement('mark');
      pill.className=id==='power_off'?'off':id.startsWith('size_')?'size':'';
      pill.textContent=t(id);row.append(pill);
    }
  }
  /** @param {string} name @param {number} value */
  function rating(name,value){
    $(name+'Score').textContent=value.toFixed(3).replace('.',say('.',','));
    const bar=$(name+'Bar');
    bar.style.left=(50+Math.min(0,value)*40)+'%';
    bar.style.width=Math.abs(value)*40+'%';
  }
  /** @param {number} n */
  function select(n){
    selected=n;pass=8;help=false;render();
  }
  function render(){
    let data=cache.get(alternate);
    if(!data){
      data=inspectEleven(alternate?80:undefined);
      cache.set(alternate,data);
    }
    const {lessons,passes}=data;
    const lesson=lessons[selected-9],order=lesson.order;
    const result=selected===11?passes[pass-1]:lesson.result;
    $('caseTitle').textContent=alternate?say('What changes if the order is 80 ml?','Что меняется, если заказать 80 мл?'):say('How one mistake ruined 48 orders','Как одна ошибка сорвала 48 заказов');
    for(const {n,result:r} of lessons){
      const button=$('lessons').children[n-9];
      button.setAttribute('aria-pressed',String(n===selected));
      button.lastChild.textContent=r.wins+' / 48';
    }
    $('teacherTitle').textContent=say('Lesson ','Урок ')+selected+say(' · what the teacher showed',' · что показал учитель');
    $('trainingOrder').textContent=order.goal.ml+say(' ml · ',' мл · ')+t('milk_'+order.goal.milk)+' · '+t('strength_'+order.goal.strength)+say(' · empty tank · ',' · бак пуст · ')+(order.on?say('on','включена'):say('off','выключена'));
    steps('teacherSteps',lesson.trace);
    $('lessonReason').textContent=selected===9?say('The machine is already off. The water can be refilled at once. The 40 ml needed are already set.','Машина уже выключена. Можно сразу долить воду. Нужные 40 мл уже выставлены.'):
      selected===11&&!alternate?say('Again the machine has to be turned off for a refill. But 40 ml are already set. The teacher never turns the knob in this lesson.','Вновь нужно выключить машину для долива. Но 40 мл уже выставлены. Ни разу за урок учитель не поворачивает ручку.'):
      say('To refill the water, the teacher turns the machine off. Then it shows how to change the volume from 40 to 80 ml.','Чтобы долить воду, учитель выключает машину. Потом он показывает, как изменить объём с 40 до 80 мл.');
    $('variant').hidden=selected!==11;
    $('actual').setAttribute('aria-pressed',String(!alternate));
    $('alternate').setAttribute('aria-pressed',String(alternate));
    passes.forEach(({wins},i)=>{
      const btn=$('passes').children[i];
      btn.setAttribute('aria-pressed',String(i+1===pass));
      btn.setAttribute('aria-label',say('Pass ','Повтор ')+(i+1)+say(', succeeded in ',', успешно ')+wins+say(' of 48',' из 48'));
      btn.firstChild.style.height=(wins/48*50)+'px';
      btn.firstChild.className=wins<48?'drop':'';
      btn.children[1].textContent=wins;
    });
    $('passScore').textContent=say('Pass ','Повтор ')+pass+say(' of 8 · succeeded in ',' из 8 · успешно ')+result.wins+say(' of 48',' из 48');
    $('caseNote').textContent=alternate?say('The experiment again, with the same first ten lessons. The volume of order 11 was changed. The extra step also changes the order in which the network is updated.','Повторный опыт с теми же первыми десятью уроками. Изменили объём заказа № 11. Из-за дополнительного шага меняется и порядок обновления сети.'):
      selected===11?say('The same weights decide the actions in different situations. See how the passes changed the choice where there is already enough water.','Одни и те же веса отвечают за выбор действий в разных ситуациях. Посмотри, как повторы изменили выбор там, где воды уже достаточно.'):
      selected===12?say('In the next lesson the network saw again how to change the volume. All 48 orders work again.','На следующем уроке сеть снова увидела, как менять объём. Все 48 заказов снова получились.'):say('Press a neighboring lesson to compare the decision in the same situation.','Нажми на соседний урок, чтобы сравнить решение в той же ситуации.');
    rating('size',result.size);rating('off',result.off);
    $('choice').textContent=say('The network’s choice: ','Выбор сети — ')+(result.choice==='power_off'?say('turn the machine off','выключить машину'):say('set 120 ml','выставить 120 мл'))+'.';
    steps('examSteps',help?result.alternative.trace:result.original.trace);
    $('rescue').hidden=!result.changed;
    $('rescue').textContent=help?say('Restore the network’s choice','Вернуть выбор сети'):say('Choose the second action once','Один раз выбрать второе действие');
    $('rescue').setAttribute('aria-pressed',String(help));
    $('impact').textContent=help?say('Succeeded in ','Успешно ')+result.corrected+say(' of 48. In each of the ',' из 48. В каждом из ')+result.changed+say(' failures, 120 ml was chosen once instead of turning off with enough water in the tank. The network took the other steps itself. The weights are the same.',' сбоев один раз выбрали 120 мл вместо выключения при достаточном запасе воды. Остальные шаги сеть сделала сама. Веса те же.'):
      result.loops?say('In ','В ')+result.loops+say(' of 48 checks the network got stuck on the power switch. After switching on it sees the same conditions again and repeats its choice.',' из 48 проверок сеть зациклилась на питании. После включения она снова видит те же условия и повторяет свой выбор.'):
      say('The order is ready. The network handled ','Заказ готов. Сеть справилась с ')+result.wins+say(' of 48 checks.',' из 48 проверок.');
  }
  for(let n=9;n<=12;n++){
    const btn=document.createElement('button'),title=document.createElement('span');
    title.textContent=say('Lesson ','Урок ')+n;btn.append(title,document.createElement('b'));
    btn.onclick=()=>{if(n<11)alternate=false;select(n)};
    $('lessons').append(btn);
  }
  for(let n=1;n<=8;n++){
    const btn=document.createElement('button'),number=document.createElement('span');
    number.textContent=say('#','№')+n;btn.append(document.createElement('i'),document.createElement('b'),number);
    btn.onclick=()=>{pass=n;help=false;render()};
    $('passes').append(btn);
  }
  $('rescue').onclick=()=>{help=!help;render()};
  $('actual').onclick=()=>{alternate=false;help=false;render()};
  $('alternate').onclick=()=>{alternate=true;help=false;render()};
  function open(){
    pause();playing=false;show();alternate=false;select(11);
    dialog.showModal();dialog.scrollTop=0;
  }
  $('caseClose').onclick=()=>dialog.close();
  $('caseOpen').hidden=false;
  $('caseOpen').onclick=open;
  if(new URLSearchParams(location.search).get('case')==='11')open();
}
setupCase();
