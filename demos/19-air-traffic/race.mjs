// @ts-check
import model from './policy.json' with {type:'json'};
import {controllers,measure,names,summarize,testSeeds,fidelity,freshSeeds} from './benchmark.mjs';
import {makeShift,replay,horizon,last,step,audit,best} from './capacity.mjs';
import {counts,points,terms,rules} from './scorecard.mjs';
import {duration,routes} from './world.mjs';
import {draw,colors} from './radar.mjs';
/** @param {string} id @returns {any} */
const $=id=>document.getElementById(id);
const fmt=(v=0)=>v.toFixed(2).replace('.',',');
const clock=(v=0)=>String(Math.floor(v/60)).padStart(2,'0')+':'+String(Math.floor(v%60)).padStart(2,'0');
let players=controllers(),day=makeShift(testSeeds[0]);
/** @type {ReturnType<typeof replay>[]} */
let runs=[];
/** @type {number[]} */
let violations=[];
let t=0,playing=true,first=0,previous=0;
let rival=5,pair=false;
/** @type {{teacher:import('./capacity.mjs').Action,student:import('./capacity.mjs').Action,count:number}[]} */
let comparisons=[];
const panels=names.map((name,i)=>{
  const panel=$('board').content.firstElementChild.cloneNode(true);
  panel.style.setProperty('--accent',colors[i]);
  panel.querySelector('h2').textContent='0'+(i+1)+'　'+name;
  const canvas=panel.querySelector('canvas');
  canvas.setAttribute('aria-label',name);
  $('boards').append(panel);
  return {panel,canvas,event:panel.querySelector('.event'),stats:panel.querySelectorAll('.scores b'),result:panel.querySelector('.result')};
});
for(const [i] of testSeeds.entries())$('shift').add(new Option('Смена '+(i+1),String(i)));
for(const [i,name] of names.entries())if(i!==3){
  for(const id of ['rival','against'])$(id).add(new Option('0'+(i+1)+' · '+name,String(i)));
}
function paint(){
  panels.forEach(({canvas,panel},i)=>{
    if(!panel.hidden)draw(canvas,{mode:i,flights:runs[i].flights,events:[],pending:null,incidents:[]},day.storms,t);
  });
}
function update(){
  if(t>=horizon)playing=false;
  $('play').textContent=playing?'Ⅱ Пауза':t>=horizon?'↺ Повтор':'▶ Старт';
  $('clock').textContent=clock(t);
  $('time').value=Math.floor(t);
  $('step').disabled=t>=horizon;
  const arrivals=day.tickets.filter(f=>f.at<=t).length;
  $('traffic').textContent='Заявки '+arrivals+' / 60　·　'+(t>last?'Вход закрыт':'До конца '+clock(Math.ceil(horizon-t)));
  const scores=runs.map((run,i)=>{
    const {result,event,stats}=panels[i];
    const inside=run.flights.filter(f=>f.start<=t);
    const exits=inside.filter(f=>f.start+duration<=t).length;
    const wait=day.tickets.slice(0,arrivals).reduce((sum,f)=>sum+((inside.find(p=>p.id===f.id)?.start??Math.floor(t))-f.at),0);
    const e=run.events[Math.floor(t/step)];
    result.textContent='Прошли '+exits;
    event.textContent=t>=horizon?'За смену прошли '+exits+' из 60':!e?'Последние рейсы выходят из сектора':
      e.path?e.path.id+' → '+routes[e.path.lane]+'　·　вариантов '+e.count:'Нет прохода · ожидание';
    event.dataset.tone=e&&!e.path?'timeout':'';
    stats[0].textContent=inside.length-exits;
    stats[1].textContent=arrivals-inside.length;
    stats[2].textContent=(wait/arrivals).toFixed(1).replace('.',',')+' с';
    stats[3].textContent=String(violations[i]);
    return exits;
  });
  const delta=scores[3]-scores[rival];
  $('lead').textContent=t<duration?'Выход с 00:36':'RL '+scores[3]+' / '+scores[rival]+'　'+(delta>0?'+':'')+delta;
  $('lead').style.color=delta<0?'#ffa591':'';
}
function seek(v=0,resume=false){
  t=Math.min(horizon,v);playing=resume;update();paint();
}
function load(){
  day=makeShift(testSeeds[Number($('shift').value)]);
  comparisons=[];
  runs=players.map((p,i)=>replay(day,p,i===3?(list,k)=>{
    if(list.length>1)comparisons.push({teacher:list[k],student:list[best(list,rules)],count:list.length});
  }:undefined));
  violations=runs.map(s=>audit(s,day));
  if(violations.some(Boolean)){
    playing=false;
    $('lead').textContent='Ошибка проверки маршрута';
    throw Error('Invalid trajectory');
  }
  compare(rival);
  seek(0,true);
}
function compare(index=5){
  rival=index;
  $('rival').value=$('against').value=String(index);
  $('boards').classList.toggle('pair',pair);
  $('pair').setAttribute('aria-pressed',String(pair));
  $('pair').textContent=pair?'Все шесть':'Только пара';
  panels.forEach(({panel},i)=>{
    panel.hidden=pair&&i!==3&&i!==rival;
    panel.classList.toggle('selected',i===3||i===rival);
    panel.style.order=pair&&i===3?'-1':'0';
  });
  first=runs[rival].events.find((a,i)=>{
    const b=runs[3].events[i];
    return a.path?.id!==b.path?.id||a.path?.lane!==b.path?.lane;
  })?.t??-1;
  $('diff').disabled=first<0;
  $('diff').textContent=first<0?'Решения совпали':'Разница · '+clock(first);
  update();paint();
}
$('pair').onclick=()=>{pair=!pair;compare(rival)};
$('against').onchange=()=>compare(Number($('against').value));
$('shift').onchange=load;
$('play').onclick=()=>seek(t>=horizon?0:t,!playing);
$('reset').onclick=()=>seek(0,true);
$('time').oninput=()=>seek(Number($('time').value));
$('step').onclick=()=>seek((Math.floor(t/step)+1)*step);
$('diff').onclick=()=>seek(first);
$('next').onclick=()=>{
  $('shift').selectedIndex=($('shift').selectedIndex+1)%testSeeds.length;
  load();window.scrollTo(0,0);
};
function frame(ts=0){
  if(!playing||document.hidden)previous=ts;
  else if(ts-previous>=30){
    const before=Math.floor(t);
    t=Math.min(horizon,t+Math.min(.2,(ts-previous)/1000)*Number($('speed').value));
    previous=ts;
    if(before!==Math.floor(t))update();
    paint();
  }
  requestAnimationFrame(frame);
}
function modal(id='help'){
  playing=false;update();$(id).showModal();
}
$('rules').onclick=()=>modal();
const signed=(n=0)=>n>0?'+'+n:String(n);
$('explain').onclick=()=>{
  const example=comparisons.find(e=>e.teacher!==e.student)??comparisons[0];
  if(!example)return;
  const {teacher,student,count}=example;
  const options=[teacher,student],values=options.map(counts);
  const different=teacher!==student;
  const moment=teacher.path.start;
  $('decision').textContent='Смена '+($('shift').selectedIndex+1)+' · '+clock(moment)+' · '+count+' вариантов. '+
    (different?'Первое расхождение. До этого момента оба диспетчера действовали одинаково.':'Все решения совпали. Первый выбор из нескольких вариантов.');
  $('routeNames').innerHTML='<tr><th>Правило и цена</th>'+options.map(({path},i)=>
    '<th>'+(i?'06':'04')+' · '+path.id+'<br>'+routes[path.lane]+'</th>').join('')+'</tr>';
  $('terms').innerHTML=terms.map(({label,index})=>'<tr><td><b>'+signed(points[index])+'</b> '+label+'</td>'+
    values.map(v=>'<td>'+signed(v[index]*points[index])+'</td>').join('')+'</tr>').join('');
  const scores=options.map(a=>rules.score(a));
  const teacherPolicy=players[3];
  if('random' in teacherPolicy)throw Error('Expected a neural policy');
  const logits=options.map(a=>fmt(teacherPolicy.score(a)));
  $('totals').innerHTML='<tr><th>Баллы правил</th><td>'+scores.join('</td><td>')+'</td></tr>'+
    '<tr><th>Оценка сети</th><td>'+logits.join('</td><td>')+'</td></tr>';
  $('why').textContent=(different&&scores[0]===scores[1]?'Баллы равны. Сработал порядок очереди и маршрутов. ':'')+
    'Сравни числа внутри каждой строки. У сети и правил разные шкалы, обе выбирают максимум.';
  $('watch').onclick=()=>{$('breakdown').close();pair=true;compare(5);seek(moment)};
  modal('breakdown');
};
/** @type {ReturnType<typeof measure>[]} */
let rows=[];
/** @type {ReturnType<typeof measure>[]} */
let extra=[];
function validation(){
  if(extra.length!==freshSeeds.length)return;
  const totals=summarize(extra),r=totals[rival],f=fidelity(extra);
  const sum=(i=0)=>extra.reduce((n,row)=>n+row[i].exits,0).toLocaleString('ru');
  $('validation').textContent='На 1 000 новых сменах сеть провела '+sum(3)+' рейсов, «'+r.name+'» — '+sum(rival)+
    '. У сети '+r.wins+' побед, '+r.ties+' ничьих, '+r.losses+' поражений. Нарушений у всех — '+totals.reduce((n,a)=>n+a.violations,0)+'.'+
    (rival===5?' Выбор правил совпал с сетью в '+f.percent.toFixed(1).replace('.',',')+'% случаев.':'');
}
$('verify').onclick=()=>{
  const current=players;
  $('verify').disabled=true;
  function batch(){
    if(current!==players)return;
    for(const seed of freshSeeds.slice(extra.length,extra.length+20))extra.push(measure(seed,current));
    $('verify').textContent='Проверено '+extra.length+' / '+freshSeeds.length;
    if(extra.length<freshSeeds.length)requestAnimationFrame(batch);
    else validation();
  }
  requestAnimationFrame(batch);
};
function report(){
  if(!rows.length)rows=testSeeds.map(seed=>measure(seed,players));
  validation();
  const totals=summarize(rows),idx=Number($('rival').value),r=totals[idx];
  $('bars').replaceChildren(...totals.map((a,i)=>{
    const line=document.createElement('div');
    line.className='bar';line.style.color=colors[i];
    line.innerHTML='<span>'+a.name+'</span><i><b style="width:'+100*a.mean/60+'%"></b></i><strong>'+fmt(a.mean)+'</strong>';
    return line;
  }));
  $('wins').innerHTML='<span data-win="1">+ Побед '+r.wins+'</span><span data-win="0">= Ничьих '+r.ties+'</span><span data-win="-1">− Поражений '+r.losses+'</span>';
  $('grid').replaceChildren(...rows.map((line,i)=>{
    const s=Math.sign(line[3].exits-line[idx].exits);
    const button=document.createElement('button');
    button.dataset.win=String(s);
    button.textContent=['−','=','+'][s+1]+(i+1);
    button.title='Смена '+(i+1)+' · RL '+line[3].exits+' / '+r.name+' '+line[idx].exits;
    button.setAttribute('aria-label',button.title);
    button.setAttribute('aria-current',String(i===$('shift').selectedIndex));
    button.onclick=()=>{$('shift').selectedIndex=i;$('summary').close();load()};
    return button;
  }));
  const f=fidelity(rows);
  $('agreement').textContent=idx===5?'На тех же вариантах, что видела сеть, правила повторили '+f.matches+' из '+f.choices+
    ' решений ('+f.percent.toFixed(1).replace('.',',')+'%). Пропущены такты без выбора.':'';
  $('caption').textContent='Разница в среднем '+(r.delta>0?'+':'')+fmt(r.delta)+' рейса за смену. Нарушений за все прогоны — '+totals.reduce((n,a)=>n+a.violations,0)+'.';
}
$('report').onclick=()=>{report();modal('summary')};
$('rival').onchange=()=>{compare(Number($('rival').value));report()};
function curve(history=model.history,data=model){
  const x=(epoch=0)=>40+epoch*2.08,y=(value=0)=>165-(value-34)*19;
  let svg='';
  for(const i of [34,36,38,40,42]){
    svg+='<path d="M40 '+y(i)+'h500" stroke="#24394b"/><text x="10" y="'+(y(i)+5)+'" fill="#abc2d6">'+i+'</text>';
  }
  for(const i of [0,60,120,180,240])svg+='<text x="'+x(i)+'" y="190" fill="#abc2d6" text-anchor="middle">'+i+'</text>';
  svg+='<path d="M40 '+y(data.oldest)+'h500" stroke="'+colors[0]+'" stroke-width="2" stroke-dasharray="6 4"/>';
  svg+='<path d="M40 '+y(data.lookahead)+'h500" stroke="'+colors[1]+'" stroke-width="2" stroke-dasharray="6 4"/>';
  svg+='<polyline fill="none" stroke="'+colors[3]+'" stroke-width="2.4" points="'+history.map(p=>x(p.epoch)+','+y(p.value)).join(' ')+'"/>';
  for(const p of history)svg+='<circle fill="'+colors[3]+'" cx="'+x(p.epoch)+'" cy="'+y(p.value)+'" r="'+(p.epoch===data.chosen?5:2.5)+'"><title>'+p.epoch+' · '+fmt(p.value)+'</title></circle>';
  $('curve').innerHTML=svg;
}
function finished(data=model){
  curve(data.history,data);
  $('progress').textContent='Пройдено '+data.episodes.toLocaleString('ru')+' учебных смен. Лучшая итерация — '+data.chosen+' из 240. На проверке '+fmt(data.history[0].value)+' → '+fmt(Math.max(...data.history.map(p=>p.value)))+' рейса.';
}
$('train').onclick=()=>modal('learning');
$('again').onclick=()=>{
  $('again').disabled=true;
  const worker=new Worker('./coach.mjs',{type:'module'});
  /** @type {typeof model.history} */
  const points=[];
  worker.onmessage=({data})=>{
    if(data.point){
      points.push(data.point);curve(points,{...model,chosen:-1});
      $('progress').textContent='Итерация '+data.point.epoch+' / 240 · учебных смен '+data.point.epoch*60+' · на проверке '+fmt(data.point.value);
    }else{
      players=controllers(data.result);rows=[];extra=[];finished(data.result);load();seek(0);
      $('verify').disabled=false;$('verify').textContent='Проверить ещё 1 000 смен';$('validation').textContent='';
      if($('summary').open)report();
      $('again').disabled=false;worker.terminate();
    }
  };
  worker.onerror=()=>{
    $('progress').textContent='Обучение прервано. Предыдущие веса сохранены.';
    $('again').disabled=false;worker.terminate();
  };
};
window.addEventListener('resize',paint);
finished();load();requestAnimationFrame(frame);
