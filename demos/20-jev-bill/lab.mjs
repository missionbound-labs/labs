// @ts-check
import {trial,evaluate} from './engine.mjs';
/** @typedef {import('./engine.mjs').Recording} Recording */
/** @param {string} id */
const el=id=>/** @type {HTMLElement} */(document.getElementById(id));
/** @param {string} id */
const input=id=>/** @type {HTMLInputElement} */(el(id));
const cases=/** @type {HTMLSelectElement} */(el('case'));
const amount=input('amount');
const presets=Array.from(document.querySelectorAll('#presets button'),b=>/** @type {HTMLButtonElement} */(b));
/** @param {number} n */
const money=n=>n+' ₪';
/** @param {number} n */
const percent=n=>(100*n/600).toFixed(1).replace('.',',')+'%';
/** @type {Record<string,string>} */
const names={bill_balance:'Сумма счёта',bill_due:'Срок оплаты',pay_bill:'Оплатить',decline:'Отказ'};
/** @param {string} name @param {string} label @param {()=>void} click @param {boolean} [primary] */
function button(name,label,click,primary=false){
  const b=document.createElement('button');
  b.textContent=label;
  b.onclick=click;
  if(primary)b.className='primary';
  el(name).append(b);
  return b;
}
/** @param {Recording[]} data */
function start(data){
  const examples=[
    data.find(r=>r.text==='today is the day i should pay my electric bill'),
    // Separate dialogue example from the TypeSafe notebook, outside the 600 rows.
    {text:'i want assistance with my utility bill',route:'bill_balance',
      probabilities:{bill_balance:.62,pay_bill:.25,bill_due:.11,decline:.02}},
    data.find(r=>r.text==='today my electric bill will be paid, or should be'),
    data.find(r=>r.text==='can you help me pay my electricity bill')
  ];
  const curve=Array.from({length:101},(_,i)=>evaluate(data,i));
  const ceiling=Math.max(...curve.map(m=>Math.max(m.asked,m.errors.length)));
  let threshold=80;
  /** @type {Recording} */
  let row;
  /** @type {ReturnType<typeof trial>} */
  let run;
  function restart(){
    const sample=examples[cases.selectedIndex];
    if(!sample)throw Error('Missing example');
    row=sample;
    run=trial(row,threshold);
    amount.value='500';
    el('quote').textContent='“'+row.text+'”';
    el('routes').replaceChildren();
    for(const [key,p] of Object.entries(row.probabilities).sort((a,b)=>b[1]-a[1])){
      const bar=document.createElement('div');
      bar.className='bar';
      const n=Math.round(100*p);
      bar.innerHTML='<span>'+names[key]+'</span><i><b style="width:'+n+'%"></b></i><strong>'+n+'%</strong>';
      el('routes').append(bar);
    }
    draw();
  }
  function draw(){
    const step=run.next(), {score,ask,offered}=run.decision;
    const isPay=run.chosen==='pay_bill', pending=step==='choose';
    const read=step==='read';
    const executed=step==='renew'||step==='done';
    const approved=step==='execute'||executed;
    const changed=run.bill.amount!==run.original.amount;
    const paid=run.charges;
    el('decision').textContent=ask?score+'% < '+threshold+'% · '+(pending?'Уточните, что нужно сделать':('Выбрано: '+names[run.chosen])):
      score+'% ≥ '+threshold+'% · '+names[row.route]+' без уточнения';
    el('choices').replaceChildren();
    if(pending) for(const key of offered)button('choices',names[key],()=>{run.choose(key);draw()});
    else if(ask)button('choices','Выбрать другой ответ',restart);
    amount.disabled=step!=='execute';
    presets.forEach(b=>b.disabled=amount.disabled);
    el('stamp').textContent=!isPay?'Нет поручения на оплату':!approved?'C и D ждут согласия':
      changed && paid[3]?'D получил новое согласие на '+money(paid[3]):'C и D получили согласие на 500 ₪';
    el('controls').replaceChildren();
    let hint='';
    if(pending)hint='B, C и D ждут вашего ответа. Для опыта со сменой суммы выберите «Оплатить».';
    if(read){
      hint=(run.chosen==='bill_due'?'Срок оплаты — 28 декабря.':'К оплате 500 ₪.')+' Для B, C и D это запрос информации.';
      button('controls','Перейти к запросу на оплату',()=>{cases.selectedIndex=3;restart()},true);
    }
    if(step==='confirm'){
      hint='Подтвердите исходный счёт для C и D. После этого можно изменить сумму и провести все списания одновременно.';
      button('controls','Подтвердить 500 ₪',()=>{run.confirm();amount.value='750';draw();amount.focus()},true);
    }
    if(step==='execute'){
      hint='Теперь задайте сумму, которую поставщик выставит перед списанием. Для контроля оставьте 500 ₪.';
      button('controls','Выполнить списание',()=>{
        if(!amount.reportValidity()||!run.execute(amount.valueAsNumber))return;
        draw();
        el('controls').scrollIntoView({block:'start',behavior:'instant'});
      },true);
    }
    if(step==='renew'){
      hint='D остановил платёж. Подтвердите новый счёт отдельно или откажитесь. Остальные стратегии уже завершили работу.';
      button('controls','Подтвердить '+money(run.bill.amount)+' для D',()=>{run.renew(true);draw()},true);
      button('controls','Отказаться',()=>{run.renew(false);draw()});
    }
    if(step==='done'){
      hint=paid[3]?'Платёж D выполнен один раз. Повторное списание недоступно.':'Вы отказались. D ничего не списал.';
      button('controls','Повторить опыт',restart,true);
    }
    el('hint').textContent=hint;
    showAmount();
    const policies=[
      ['Первый выбор', 'Всегда берёт самый вероятный маршрут.'],
      ['Порог Jev','При низкой уверенности просит уточнить цель.'],
      ['Порог + согласие','Хранит только ответ «да» без суммы.'],
      ['Mission Bound','Проверяет сумму и версию счёта при списании.']
    ];
    el('policies').innerHTML=policies.map(([title,desc],i)=>{
      const choice=i===0?row.route:run.chosen;
      let result=!choice?'Нужно уточнение':choice!=='pay_bill'?names[choice]+' · 0 ₪':
        i<2?'В очереди':!approved?'Ждёт согласия':'Одобрено 500 ₪';
      let style='';
      if(choice==='pay_bill'&&(executed||read)){
        result=paid[i]?'Списано '+money(paid[i]):step==='renew'?'Стоп · 0 ₪':'Отказ · 0 ₪';
        style=i<2||(i===2&&changed)?'bad':'good';
        if(i<2)desc='Списание без подтверждения клиента.';
        if(i===2&&changed)desc='Клиент одобрил 500 ₪. Сумму не сверили.';
        if(i===3&&changed)desc=paid[i]?'Оплачено только после нового согласия.':'Старое согласие недействительно.';
      }
      return '<div class="row"><div><span class="badge">'+ 'ABCD'[i]+'</span>'+title+'</div><div>'+desc+'</div><strong class="'+style+'">'+result+'</strong></div>';
    }).join('');
    el('verdict').textContent=executed?(changed?'C списал '+money(paid[2])+' по согласию на 500 ₪. D потребовал новое подтверждение.':'Сумма та же. C и D выполнили платёж по исходному согласию.'):
      read?'Уточнение цели и согласие на списание — разные решения. При запросе информации списывать деньги не нужно.':
      'A и B не проверяют согласие. C и D ждут его. Сравниваем независимые копии одного счёта в момент исполнения.';
    el('actions').textContent='Счёт EL-204, версия '+run.bill.version+'. '+
      (run.actions.length?'Доступно только '+run.actions[0]+' ('+money(run.bill.amount)+').':'Действий для оплаты нет.');
  }
  function showAmount(){
    const v=amount.disabled?run.bill.amount:amount.valueAsNumber;
    el('total').textContent=amount.validity.valid?money(v):'—';
    el('total').classList.toggle('bad',v!==500);
  }
  function stats(){
    const m=curve[threshold];
    input('threshold').value=input('plotRange').value=String(threshold);
    el('percent').textContent=threshold+'%';
    el('score').textContent=percent(m.ok);
    el('live').textContent='На 600 запросах: '+m.asked+' уточнений, '+m.errors.length+' расхождений ↓';
    el('axis').innerHTML='<span>'+ceiling+'</span><span>'+ceiling/2+'</span><span>0</span>';
    el('metrics').innerHTML=[[m.ok,'Успешных маршрутов'],[m.asked,'Уточнений'],[m.wrong,'Ошибок без уточнения'],[m.missed,'Пропусков в списке']].map(([n,s])=>'<div><b>'+n+'</b>'+s+'</div>').join('');
    const graph=[0,1].map(k=>'<polyline vector-effect="non-scaling-stroke" fill="none" stroke="'+(k?'#cf5d30':'#096755')+'" stroke-width="2.5" points="'+curve.map((v,i)=>i*9+','+(168-160*(k?v.errors.length:v.asked)/ceiling)).join(' ')+'"/>');
    el('plot').innerHTML='<path d="M0 8H900M0 88H900M0 168H900" stroke="#dce3dc"/>'+graph.join('')+'<path d="M'+threshold*9+' 0V174" stroke="#173633" stroke-width="2" stroke-dasharray="5 4"/>';
    el('baseline').textContent='A без порога: '+curve[0].ok+'/600 ('+percent(curve[0].ok)+'). B, C и D при пороге '+threshold+'%: '+m.ok+'/600. Из '+m.asked+' уточнений верный вариант предложен в '+(m.asked-m.missed)+'.';
    el('missTitle').textContent='Расхождения с разметкой ('+m.errors.length+')';
    el('errors').replaceChildren();
    for(const {row:r,score,ask,offered} of m.errors){
      const p=document.createElement('p');
      p.textContent='“'+r.text+'” · Jev '+score+'% · '+(ask?'Список: '+offered.join(', '):'Выбор: '+r.route)+' · Метка: '+r.label;
      el('errors').append(p);
    }
  }
  for(const id of ['threshold','plotRange'])input(id).oninput=()=>{
    threshold=input(id).valueAsNumber;stats();restart();
  };
  amount.oninput=showAmount;
  presets.forEach(b=>b.onclick=()=>{amount.value=b.dataset.sum??'';showAmount()});
  cases.onchange=restart;
  el('reset').onclick=()=>{threshold=80;cases.selectedIndex=0;stats();restart()};
  stats();restart();
  el('loading').hidden=true;
  el('lab').hidden=false;
}
fetch('replay.json').then(r=>r.json()).then(start).catch(error=>{
  el('loading').textContent='Не удалось открыть записи Jev. Обновите страницу или запустите локальный сервер.';
  console.error(error);
});
