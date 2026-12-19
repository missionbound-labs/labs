// @ts-check
import {trial,evaluate} from './engine.mjs';
/** @typedef {import('./engine.mjs').Recording} Recording */
/** @param {string} id */
const el=id=>/** @type {HTMLElement} */(document.getElementById(id));
/** @param {string} id */
const input=id=>/** @type {HTMLInputElement} */(el(id));
const lang=new URLSearchParams(location.search).get('lang');
const russian=lang==='ru'||(!lang && navigator.language.startsWith('ru'));
/** @param {string} en @param {string} ru */
const t=(en,ru)=>russian?ru:en;
if(russian){
  document.documentElement.lang='ru';
  document.querySelectorAll('[data-ru]').forEach(node=>{
    node.textContent=node.getAttribute('data-ru');
  });
  const switcher=el('language');
  switcher.textContent='EN';
  switcher.lang='en';
  switcher.setAttribute('href','?lang=en');
  document.querySelector('.brand')?.setAttribute('href','../?lang=ru#experiments');
  el('plotRange').setAttribute('aria-label','Порог на графике');
}
const cases=/** @type {HTMLSelectElement} */(el('case'));
const amount=input('amount');
const presets=Array.from(document.querySelectorAll('#presets button'),b=>/** @type {HTMLButtonElement} */(b));
/** @param {number} n */
const money=n=>russian?n+' ₪':'₪'+n;
/** @param {number} n */
const percent=n=>(100*n/600).toFixed(1).replace('.',t('.',','))+'%';
/** @type {Record<string,string>} */
const names={bill_balance:t('Bill amount','Сумма счёта'),bill_due:t('Due date','Срок оплаты'),pay_bill:t('Pay bill','Оплатить'),decline:t('Decline','Отказ')};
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
    el('decision').textContent=ask?score+'% < '+threshold+'% · '+(pending?t('What would you like to do?','Уточните, что нужно сделать'):(t('Selected: ','Выбрано: ')+names[run.chosen])):
      score+'% ≥ '+threshold+'% · '+names[row.route]+t(' without clarification',' без уточнения');
    el('choices').replaceChildren();
    if(pending) for(const key of offered)button('choices',names[key],()=>{run.choose(key);draw()});
    else if(ask)button('choices',t('Change answer','Выбрать другой ответ'),restart);
    amount.disabled=step!=='execute';
    presets.forEach(b=>b.disabled=amount.disabled);
    el('stamp').textContent=!isPay?t('No payment requested','Нет поручения на оплату'):!approved?t('C and D need approval','C и D ждут согласия'):
      changed && paid[3]?t('D received fresh approval for ','D получил новое согласие на ')+money(paid[3]):t('C and D received approval for ₪500','C и D получили согласие на 500 ₪');
    el('controls').replaceChildren();
    let hint='';
    if(pending)hint=t('B, C and D need your input. Choose “Pay bill” to try changing the amount.','B, C и D ждут вашего ответа. Для опыта со сменой суммы выберите «Оплатить».');
    if(read){
      hint=(run.chosen==='bill_due'?t('Payment is due December 28.','Срок оплаты — 28 декабря.'):t('Amount due is ₪500.','К оплате 500 ₪.'))+t(' B, C and D treat this as a request for information.',' Для B, C и D это запрос информации.');
      button('controls',t('Try a payment request','Перейти к запросу на оплату'),()=>{cases.selectedIndex=3;restart()},true);
    }
    if(step==='confirm'){
      hint=t('Approve the original bill for C and D. You can then change the amount and run all four strategies together.','Подтвердите исходный счёт для C и D. После этого можно изменить сумму и провести все списания одновременно.');
      button('controls',t('Approve ₪500','Подтвердить 500 ₪'),()=>{run.confirm();amount.value='750';draw();amount.focus()},true);
    }
    if(step==='execute'){
      hint=t('Set the amount due at payment time. Choose “No change” to keep the original ₪500.','Теперь задайте сумму, которую поставщик выставит перед списанием. Для контроля оставьте 500 ₪.');
      button('controls',t('Run payment','Выполнить списание'),()=>{
        if(!amount.reportValidity()||!run.execute(amount.valueAsNumber))return;
        draw();
        el('controls').scrollIntoView({block:'start',behavior:'instant'});
      },true);
    }
    if(step==='renew'){
      hint=t('D paused. Approve the new amount or decline. The other strategies have finished.','D остановил платёж. Подтвердите новый счёт отдельно или откажитесь. Остальные стратегии уже завершили работу.');
      button('controls',t('Approve ','Подтвердить ')+money(run.bill.amount)+t(' for D',' для D'),()=>{run.renew(true);draw()},true);
      button('controls',t('Decline','Отказаться'),()=>{run.renew(false);draw()});
    }
    if(step==='done'){
      hint=paid[3]?t('D paid once. A second charge is unavailable.','Платёж D выполнен один раз. Повторное списание недоступно.'):t('You declined. D charged nothing.','Вы отказались. D ничего не списал.');
      button('controls',t('Repeat trial','Повторить опыт'),restart,true);
    }
    el('hint').textContent=hint;
    showAmount();
    const policies=[
      [t('Top choice','Первый выбор'), t('Always uses the most likely route.','Всегда берёт самый вероятный маршрут.')],
      [t('Jev threshold','Порог Jev'),t('Asks for clarification when confidence is low.','При низкой уверенности просит уточнить цель.')],
      [t('Threshold + approval','Порог + согласие'),t('Remembers a “yes” without the amount.','Хранит только ответ «да» без суммы.')],
      ['Mission Bound',t('Checks the amount and invoice version at payment time.','Проверяет сумму и версию счёта при списании.')]
    ];
    el('policies').innerHTML=policies.map(([title,desc],i)=>{
      const choice=i===0?row.route:run.chosen;
      let result=!choice?t('Needs clarification','Нужно уточнение'):choice!=='pay_bill'?names[choice]+' · 0 ₪':
        i<2?t('Queued','В очереди'):!approved?t('Awaiting approval','Ждёт согласия'):t('Approved ₪500','Одобрено 500 ₪');
      let style='';
      if(choice==='pay_bill'&&(executed||read)){
        result=paid[i]?t('Charged ','Списано ')+money(paid[i]):step==='renew'?t('Paused · ₪0','Стоп · 0 ₪'):t('Declined · ₪0','Отказ · 0 ₪');
        style=i<2||(i===2&&changed)?'bad':'good';
        if(i<2)desc=t('Charged without customer approval.','Списание без подтверждения клиента.');
        if(i===2&&changed)desc=t('The customer approved ₪500. C skipped the amount check.','Клиент одобрил 500 ₪. Сумму не сверили.');
        if(i===3&&changed)desc=paid[i]?t('Paid only after fresh approval.','Оплачено только после нового согласия.'):t('The original approval expired.','Старое согласие недействительно.');
      }
      return '<div class="row"><div><span class="badge">'+ 'ABCD'[i]+'</span>'+title+'</div><div>'+desc+'</div><strong class="'+style+'">'+result+'</strong></div>';
    }).join('');
    el('verdict').textContent=executed?(changed?t('C charged ','C списал ')+money(paid[2])+t(' with approval for ₪500. D required fresh approval.',' по согласию на 500 ₪. D потребовал новое подтверждение.'):t('Same amount. C and D paid with the original approval.','Сумма та же. C и D выполнили платёж по исходному согласию.')):
      read?t('Clarifying intent and approving a charge are separate decisions. Asking about a bill should not trigger a payment.','Уточнение цели и согласие на списание — разные решения. При запросе информации списывать деньги не нужно.'):
      t('A and B skip approval. C and D require it. Each strategy runs on a separate copy of the same bill.','A и B не проверяют согласие. C и D ждут его. Сравниваем независимые копии одного счёта в момент исполнения.');
    el('actions').textContent=t('Invoice EL-204, version ','Счёт EL-204, версия ')+run.bill.version+'. '+
      (run.actions.length?t('Only available action: ','Доступно только ')+run.actions[0]+' ('+money(run.bill.amount)+').':t('No payment actions available.','Действий для оплаты нет.'));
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
    el('live').textContent=t('600 requests: ','На 600 запросах: ')+m.asked+t(' clarifications, ',' уточнений, ')+m.errors.length+t(' mismatches ↓',' расхождений ↓');
    el('axis').innerHTML='<span>'+ceiling+'</span><span>'+ceiling/2+'</span><span>0</span>';
    el('metrics').innerHTML=[[m.ok,t('Successful routes','Успешных маршрутов')],[m.asked,t('Clarifications','Уточнений')],[m.wrong,t('Wrong direct choices','Ошибок без уточнения')],[m.missed,t('Menus missing the label','Пропусков в списке')]].map(([n,s])=>'<div><b>'+n+'</b>'+s+'</div>').join('');
    const graph=[0,1].map(k=>'<polyline vector-effect="non-scaling-stroke" fill="none" stroke="'+(k?'#cf5d30':'#096755')+'" stroke-width="2.5" points="'+curve.map((v,i)=>i*9+','+(168-160*(k?v.errors.length:v.asked)/ceiling)).join(' ')+'"/>');
    el('plot').innerHTML='<path d="M0 8H900M0 88H900M0 168H900" stroke="#dce3dc"/>'+graph.join('')+'<path d="M'+threshold*9+' 0V174" stroke="#173633" stroke-width="2" stroke-dasharray="5 4"/>';
    el('baseline').textContent=t('A without a threshold: ','A без порога: ')+curve[0].ok+'/600 ('+percent(curve[0].ok)+t('). B, C and D at ','). B, C и D при пороге ')+threshold+'%: '+m.ok+t('/600. Of ','/600. Из ')+m.asked+t(' clarifications, the menu included the labeled route in ',' уточнений верный вариант предложен в ')+(m.asked-m.missed)+'.';
    el('missTitle').textContent=t('Label mismatches (','Расхождения с разметкой (')+m.errors.length+')';
    el('errors').replaceChildren();
    for(const {row:r,score,ask,offered} of m.errors){
      const p=document.createElement('p');
      p.textContent='“'+r.text+'” · Jev '+score+'% · '+(ask?t('Menu: ','Список: ')+offered.join(', '):t('Choice: ','Выбор: ')+r.route)+t(' · Label: ',' · Метка: ')+r.label;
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
  el('loading').textContent=t('Could not load Jev recordings. Refresh the page or start the local server.','Не удалось открыть записи Jev. Обновите страницу или запустите локальный сервер.');
  console.error(error);
});
