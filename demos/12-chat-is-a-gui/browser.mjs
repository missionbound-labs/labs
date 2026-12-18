// @ts-check
/** @param {string} id */
const el=id=>/** @type {HTMLElement} */(document.getElementById(id));
/** @param {string} tag @param {string} text @param {string} [cls] */
function node(tag,text,cls='') {
  const n=document.createElement(tag);
  n.className=cls;
  n.textContent=text;
  return n;
}
/** @param {any} value */
const json=value=>JSON.stringify(value,null,2);
const text=/** @type {HTMLTextAreaElement} */(el('text'));
const form=/** @type {HTMLFormElement} */(document.querySelector('form'));
const log=el('log');
const examples={
  quote:'My plans changed. How much could I get back on AC-1001? Just give me a quote.',
  support:'Please open support. I want to discuss the cancellation fee.',
  ru:'У меня поменялись планы. Сколько мне вернут за билет AC-1001? Только рассчитай сумму.'
};
const scenes={bookings:'Bookings',refund:'Refund',confirm:'Confirm',support:'Support'};
/** @type {any} */
let state;
let customerKey='', busy=false, moves=0;
el('gallery').hidden=location.pathname!=='/airline/';

/** @param {string} path @param {object} body */
async function post(path,body) {
  const res=await fetch('api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const data=await res.json();
  if (!res.ok) throw Error(data.error);
  return data;
}
function controls() {
  for (const b of document.querySelectorAll('button:not(#copy)')) {
    if (b instanceof HTMLButtonElement) b.disabled=busy || (b.id!=='reset' && !state) || (b.id==='send' && !text.value.trim());
  }
}
/** @param {()=>Promise<void>} work */
async function run(work) {
  if (busy) return;
  busy=true;
  controls();
  el('status').textContent='';
  try { await work(); }
  catch (e) { el('status').textContent=e instanceof Error?e.message:'Connection failed. Please retry.'; }
  finally {
    busy=false;
    el('status').className='';
    controls();
  }
}
/** @param {string} who @param {string} words @param {string} [cls] */
function message(who,words,cls='') {
  const item=node('div','',cls);
  item.append(node('small',who),node('div',words));
  log.append(item);
  log.scrollTop=log.scrollHeight;
}
/** @param {any} data */
function screenData(data) {
  const box=el('screen');
  box.replaceChildren(node('strong',state.screen.title));
  for (const b of data.bookings || (data.booking?[data.booking]:[])) {
    const row=node('div','','flight');
    row.append(node('b',b.id),node('span',b.route.replace(' to ',' → ')),
      node('span',b.refunded?'refunded':b.status.replaceAll('_',' ')),node('b','$'+b.fare));
    box.append(row);
  }
  for (const r of data.reasons || []) box.append(node('p',r.label+' · '+(r.eligible?'up to $'+r.max:r.why)));
  if (data.pending) box.append(node('p',data.pending.label+' · $'+data.pending.amount+' · '+(state.approved?'Approved, unpaid':'Awaiting approval'),'quote'));
  if (state.screen.scene==='support') box.append(node('p','Write a message to the airline. A ticket stays in this session.'));
}
/** @param {any} next */
function show(next) {
  const before=state;
  state=next;
  const {screen,quote,approved,step,refunds,tickets}=state;
  const names=screen.actions;
  const old=before?.screen.actions || names;
  const changes=[...names.filter(n=>!old.includes(n)).map(n=>'＋ '+n),...old.filter(n=>!names.includes(n)).map(n=>'− '+n)];
  el('screens').replaceChildren(...Object.entries(scenes).map(([key,label])=>node('span',label,key===screen.scene?'here':'')));
  screenData(screen.data);
  el('tools').replaceChildren(...names.map(n=>node('code',n,old.includes(n)?'':'added')));
  el('count').textContent=String(names.length);
  el('delta').replaceChildren(...changes.map(c=>node('span',c,c.startsWith('−')?'lost':'gain')));
  el('schema').textContent=json(state.schema);
  const approval=el('approve');
  approval.replaceChildren();
  if (quote) {
    const label=quote.booking+' · $'+quote.amount+' '+quote.currency;
    const button=node('button','Approve '+label,'primary');
    button.onclick=()=>run(async()=>{
      const updated=await post('approve',{id:state.id,revision:state.revision,quote,customerKey});
      message('Customer approval',label+' approved. No payment yet. Ask the agent to proceed.','record');
      show(updated);
    });
    if (approved) approval.append(node('b',label+' approved. Ask the agent to proceed.'));
    else approval.append(button,node('p','Unlock payment for this quote only. Typing “yes” cannot unlock it.'));
  }
  const ledger=el('ledger');
  ledger.replaceChildren(node('strong',refunds.length+' refunds · '+tickets.length+' tickets'));
  for (const r of refunds) ledger.append(node('p',r.ref+' · '+r.bookingId+' · $'+r.amount+' refunded','gain'));
  for (const t of tickets) ledger.append(node('p',t.ref+' · '+t.message,'gain'));
  const decision=el('decision');
  decision.replaceChildren();
  if (before) {
    const result=step?.result;
    const title=step?.action?.name || (step?'Reply only':'Customer approval');
    const verdict=result?(result.ok?'Allowed':'Rejected'):(step?'No call':'Recorded');
    const route=before.screen.scene+' → '+screen.scene;
    const detail=node('details','');
    detail.append(node('summary',++moves+' · '+title+' · '+verdict+' · '+route),
      node('pre',json({before:before.screen,schema:before.schema,step:step || {approval:quote},after:screen})));
    el('steps').prepend(detail);
    decision.append(node('small','Last move · '+route),node('div',title+' · '+verdict,result?.ok===false?'lost':''));
    if (step?.reply) message('Codex · draft',step.reply);
    if (result?.ok===false) message('Airline · blocked',result.reason,'lost');
    if (result?.ok && quote) message('Airline · quote',quote.booking+' · $'+quote.amount+' USD. No refund issued.','record');
    if (result?.refund) message('Airline · simulated receipt',result.refund.ref+' · $'+result.refund.amount+' refunded.','record');
    if (result?.ticket) message('Airline · simulated ticket',result.ticket.ref+' created.','record');
  } else decision.append(node('p','Each move is checked by the airline. The model can also reply without using a tool.'));
  if (quote && !approved) decision.append(node('p','confirm_refund is locked until you approve this amount.'));
}
function reset() {
  return run(async()=>{
    const {customerKey:key,...start}=await post('start',{});
    customerKey=key;
    state=null;
    moves=0;
    log.replaceChildren();
    el('steps').replaceChildren();
    text.value='';
    message('Airline · fictional account','Try AC-1001 for a change of plans, or AC-1003 for a cancelled flight. You can change your mind at any point.','record');
    show(start);
  });
}
el('reset').onclick=reset;
text.oninput=controls;
text.onkeydown=e=>{
  if (e.key==='Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    form.requestSubmit();
  }
};
for (const [key,value] of Object.entries(examples)) {
  document.querySelector('[data-example="'+key+'"]')?.addEventListener('click',()=>{
    text.value=value;
    text.focus();
    controls();
  });
}
form.onsubmit=e=>{
  e.preventDefault();
  const prompt=text.value.trim();
  if (!prompt || busy || !state) return;
  void run(async()=>{
    message('You',prompt,'user');
    text.value='';
    for (let i=1;i<=4;i++) {
      el('status').className='working';
      el('status').textContent='Codex is reading '+state.screen.title+' · step '+i+' of up to 4…';
      try {
        show(await post('turn',{id:state.id,revision:state.revision,text:i===1?prompt:undefined}));
      } catch (err) {
        if (!text.value) text.value=prompt;
        message('Step interrupted','Check the current screen and records before retrying.','lost');
        throw err;
      }
      if (!state.more) break;
    }
    el('status').textContent='';
  });
};
el('copy').onclick=async()=>{
  try {
    const res=await fetch('AGENT-PROMPT.md');
    if (!res.ok) throw Error();
    await navigator.clipboard.writeText(await res.text());
    el('copy').textContent='Copied';
  } catch { el('copy').textContent='Open “Read prompt” to copy manually'; }
};
void reset();
