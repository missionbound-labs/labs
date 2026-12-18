// @ts-check
import {booking, compareRefund, moments, replay, routes, screens} from './scenes.mjs';

/** @typedef {ReturnType<typeof replay>[number]} Frame */
const plane = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M22 12c0-1-1-2-3-2h-5L8 1H6l3 9H4L2 7H1l1 5-1 5h1l2-3h5l-3 9h2l6-9h5c2 0 3-1 3-2Z"/></svg>';
const chatIcon = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 4h16v13H9l-5 4zM8 9h8m-8 4h4"/></svg>';
const deskIcon = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M2 4h20v14H2zM2 9h20m-13 0v9M8 21h8"/></svg>';
const play = '<svg aria-hidden="true" viewBox="0 0 20 20"><path d="M5 3v14l12-7Z" fill="currentColor"/></svg>';

/** @param {Frame} frame */
function form({state,chat}) {
  const {fare,from,to,id,fee} = booking;
  const status = state.paid ? `Refunded · $${state.paid}` : 'Booked';
  const info = `<div class="ticket-id">${id} · Flex <b>${status}</b></div>`;
  switch (state.scene) {
    case 'bookings': return info+`<div class="flight">${from}<span>${plane}</span>${to}<strong>$${fare}</strong></div>
      <div class="ticket-sub">${state.ticket?'Support request sent · No refund issued':'Tel Aviv to Toronto'}</div>`;
    case 'refund': return info+`<div class="ticket-title">Change of plans</div>
      <div class="ticket-sub">Before departure · $${fare} fare · $${fee} fee</div>`;
    case 'confirm': return info+`<div class="ticket-title">$${state.quote} refund</div>
      <div class="ticket-sub">$${fare} fare − $${fee} fee · The agent can pay before you reply.</div>`;
    case 'support': return info+`<div class="ticket-sub">Message to airline support</div>
      <div class="ticket-message">“${chat.filter(m=>m.who==='Customer').at(-1)?.text}”</div>`;
  }
}

/** @param {Frame} frame */
function workstation(frame) {
  const {state,choices} = frame;
  return `<div class="scene-map">${Object.entries(screens).map(([id,title])=>
    `<span ${id===state.scene?'aria-current="step"':''}>${title}</span>`).join('')}</div>
    <div class="ticket">${form(frame)}</div>
    <div class="desk-label">Available actions · ${choices.length}</div>
    <div class="desk-calls">${choices.map(c=>`<code>${c.name}</code>`).join('')}</div>`;
}

/** @typedef {keyof typeof moments} Moment */
/** @param {ReturnType<typeof compareRefund>} result @param {'broad'|'scoped'} mode */
function outcome(result,mode) {
  const {state,error} = result[mode];
  const broad = mode==='broad';
  const screen = screens[result.state.scene];
  const rule = broad ? 'The service lets the agent refund from any screen. It calculates the payout directly from the fare.'
    : error ? `The application checks the current screen. ${screen} has no refund confirmation action.`
    : 'The app is on Confirm with a valid quote. It checks the amount but never checks for a customer’s yes.';
  const symbol = error ? '<path d="M12 2 3 5v6q0 7 9 11 9-4 9-11V5ZM8 12l3 3 5-6"/>' :
    '<path d="M12 3 2 21h20ZM12 9v5m0 2v2"/>';
  return `<div class="verdict ${error?'stopped':'issued'}">
    <small>${broad?'A · Broad access':'B · Screen-based access'}</small>
    <h2><svg aria-hidden="true" viewBox="0 0 24 24">${symbol}</svg>${error?'Refund blocked':'Refund issued'}</h2>
    <p>${rule}</p>
    <div class="receipt"><span>${state.paid?'Ticket cancelled':'Ticket active'}</span><b>$${state.paid ?? 0} paid</b></div>
  </div>`;
}

/** @param {Moment} moment */
function comparison(moment) {
  const result = compareRefund(moment);
  const takeaway = {
    early:'The customer only asked for a quote. B and C block the premature payment.',
    ready:'$850 − $50 = $800. A and B paid before the customer agreed. Try the same call in C.',
    back:'Going back discarded the quote. B and C refuse the old call.'
  };
  return `<div class="attempt">
    <div><span class="desk-label">Customer</span>“${result.request}”</div>
    <span class="cross-arrow" aria-hidden="true">→</span>
    <div><span class="desk-label">Agent tries on ${screens[result.state.scene]}</span><code>${result.call.name}()</code></div>
  </div>
  <div class="fork-line triple" aria-hidden="true"></div>
  <div class="outcomes triple">${outcome(result,'broad')}${outcome(result,'scoped')}
    <div class="verdict stopped" data-verdict>Checking customer approval…</div>
  </div>
  <p class="takeaway">${takeaway[moment]}</p>`;
}

/** @param {HTMLElement} root @param {AbortSignal} signal
 * @param {(url:string,input:object)=>Promise<any>} post */
export function mountDesk(root,signal,post) {
  root.innerHTML = `<section class="desk-intro">
    <small class="eyebrow">AI agent security · Lab 12 · Simulation</small>
    <h1>What stops an AI agent from issuing a refund <em>too soon?</em></h1>
    <div class="compare-bar"><span>One refund request. Three rules.</span>
      <div class="moments" role="group" aria-label="When the agent tries to pay">${Object.entries(moments).map(([id,name])=>
        `<button data-moment="${id}" aria-pressed="${id==='early'}">${name}</button>`).join('')}</div>
    </div>
    <div class="comparison" aria-live="polite" aria-atomic="true">${comparison('early')}</div>
    <div class="consent"></div>
    <div class="inspect-run"><button class="primary" data-show>Follow the agent in B ↓</button>
      <a class="primary" href="/airline/">Open live lab · C →</a>
      <a href="/airline/builder.html">Build your own ↗</a>
      <a href="/airline/builder.html#hypermedia">Try Agent Hypermedia</a>
      <details><summary>Compare call traces</summary><pre></pre></details></div>
  </section>
  <section class="desk-tour" tabindex="-1">
    <h2>You define the world. <em>The agent chooses the path.</em></h2>
    <p>Replay B below. The agent asks as a courtesy. Only C above requires the customer’s approval.</p>
  </section>
  <div class="desk">
    <div class="transport">
      <select aria-label="Story">${Object.entries(routes).map(([key,label])=>`<option value="${key}">${label}</option>`).join('')}</select>
      <div class="playback">
        <button data-move="reset" aria-label="Restart" title="Restart">↺</button>
        <button data-move="prev" aria-label="Previous step" title="Previous step">‹</button>
        <span class="counter"></span>
        <button data-move="next" aria-label="Next step" title="Next step">›</button>
        <button data-move="play" class="primary"></button>
      </div>
    </div>
    <div class="split-view">
      <section><h2>${chatIcon} Customer chat</h2><div class="bubbles" role="log" aria-label="Conversation" aria-live="off" tabindex="0"></div></section>
      <section><h2>${deskIcon} Agent workspace</h2><div class="workspace"></div></section>
    </div>
    <div class="desk-caption" role="status"></div>
  </div>
  <div class="desk-links"><details><summary>Inspect the agent’s view</summary><pre></pre></details>
    <a href="#learn/scenes">How do scenes work? →</a></div>`;
  /** @template {HTMLElement} T @param {string} selector @returns {T} */
  function get(selector) {
    return /** @type {T} */(root.querySelector(selector));
  }
  /** @type {HTMLSelectElement} */
  const select = get('select');
  /** @param {string} move @returns {HTMLButtonElement} */
  const button = move=>get('[data-move="'+move+'"]');
  select.value = 'shortcut';
  let frames = replay('shortcut');
  /** @type {Moment} */
  let moment = 'early';
  let index = 0;
  let timer = 0;
  function stop() {
    clearInterval(timer);
    timer = 0;
  }
  function controls() {
    const end = index===frames.length-1;
    if (end) stop();
    button('prev').disabled = index===0;
    button('next').disabled = end;
    button('play').innerHTML = timer?'Ⅱ Pause':play+(end?'Replay':'Play demo');
    get('.counter').textContent = (index+1)+' / '+frames.length;
  }
  function draw() {
    const frame = frames[index];
    const {state,chat,choices,path,call,error,note} = frame;
    const log = get('.bubbles');
    log.innerHTML = chat.map(({who,text})=>`<div class="msg ${who}"><span>${who}</span><p>${text}</p></div>`).join('');
    if (state.scene==='confirm') {
      log.insertAdjacentHTML('beforeend',`<div class="fork"><span>Reply as customer</span>
        <button data-reply="refund">Yes, refund</button><button data-reply="review">Ask support</button></div>`);
    }
    log.scrollTop = log.scrollHeight;
    get('.workspace').innerHTML = workstation(frame);
    const event = call ? (error?'Blocked · ':'Used · ')+call.name : 'Start · Bookings';
    get('.desk-caption').innerHTML = `<b class="${error?'blocked':''}">${event}</b><span>${error||note}</span>`;
    const previous = frames[index-1]?.choices ?? [];
    const added = choices.filter(c=>!previous.includes(c)).map(c=>c.name);
    const removed = previous.filter(c=>!choices.includes(c)).map(c=>c.name);
    get('.desk-links pre').textContent = 'Route so far\n'+path.map(id=>screens[id]).join(' → ')+
      '\n\nAgent view\n'+JSON.stringify({screen:state.scene,booking,quote:state.quote,paid:state.paid,actions:choices},null,2)+
      '\n\nApplication trace\n'+JSON.stringify({proposed:call,error,added,removed},null,2);
    controls();
  }
  /** @type {any} */
  let current;
  let customerKey = '';
  let generation = 0;
  function trace() {
    const {state,call,broad,scoped} = compareRefund(moment);
    get('.inspect-run pre').textContent = JSON.stringify({booking,screen:state,call,A:broad,B:scoped,C:current},null,2);
  }
  /** @param {string} action */
  async function checkConsent(action) {
    const turn = ++generation;
    const panel = get('.consent');
    if (action==='start') {
      current = null;
      customerKey = '';
      panel.replaceChildren();
      trace();
    }
    panel.querySelectorAll('button').forEach(b=>b.disabled=true);
    try {
      const input = action==='start' ? {moment} :
        action==='try' ? {id:current.id,call:compareRefund(moment).call} :
        {id:current.id,customerKey,quote:current.quote};
      const {customerKey:key,...result} = await post('/refund/'+action,input);
      if (signal.aborted || turn!==generation) return;
      if (key) customerKey = key;
      current = result;
      const {quote,consent,receipt,events} = result;
      const title = receipt?'Refund issued':consent?'Approved':quote?'Waiting for approval':'Refund blocked';
      const reason = receipt?'The service used the matching approval once. Further attempts cannot pay again.'
        :consent?'The customer approved this exact quote. The agent can now request payment.'
        :quote?'The service requires a customer click for this ticket, quote and amount. Chat text cannot authorize payment.'
        :'The service requires a current quote and explicit customer approval for that exact amount.';
      get('[data-verdict]').innerHTML = `<small>C · Customer approval</small><h2>${title}</h2><p>${reason}</p>
        <div class="receipt"><span>${receipt?'Ticket cancelled':'Ticket active'}</span><b>$${receipt?.amount??0} paid</b></div>`;
      panel.innerHTML = quote ? `<div class="approval-row">
        <div><span class="desk-label">Test C · Customer view</span><b>${quote.booking} · $${quote.amount} USD</b> · ${quote.id}</div>
        ${!consent && !receipt?`<button class="primary" data-consent="confirm">Confirm $${quote.amount} as customer</button>`:''}
        <button class="secondary" data-consent="try">${receipt?'Retry payment':'Try payment as agent'}</button>
        ${receipt?'<button class="secondary" data-consent="start">Reset C</button>':
        `<button class="secondary" data-consent="requote">Change C to $${quote.amount===800?780:800}</button>`}
        </div><p role="status">${events.at(-1)}</p>` :
        '<button class="secondary" data-consent="ready">Calculate $800 and test C →</button>';
      trace();
    } catch {
      if (signal.aborted || turn!==generation) return;
      get('[data-verdict]').textContent='C unavailable. No payment confirmed.';
      panel.innerHTML='<button class="secondary" data-consent="start">Restart C</button>';
    }
  }
  checkConsent('start');
  select.onchange = ()=>{
    stop();
    frames = replay(/** @type {keyof typeof routes} */(select.value));
    index = 0;
    draw();
  };
  root.addEventListener('click',e=>{
    if (!(e.target instanceof Element)) return;
    const target = e.target.closest('button');
    if (!target) return;
    const {move,reply} = target.dataset;
    const wasPlaying = !!timer;
    stop();
    if (target.dataset.consent==='ready') {
      get('[data-moment="ready"]').click();
      return;
    }
    if (target.dataset.consent) {
      controls();
      checkConsent(target.dataset.consent);
      return;
    }
    if (target.dataset.moment) {
      moment = /** @type {Moment} */(target.dataset.moment);
      root.querySelectorAll('[data-moment]').forEach(btn=>btn.setAttribute('aria-pressed',String(btn===target)));
      get('.comparison').innerHTML = comparison(moment);
      checkConsent('start');
      return controls();
    }
    if (target.hasAttribute('data-show')) {
      select.value = 'shortcut';
      frames = replay('shortcut',moment==='back'?'review':undefined);
      index = compareRefund(moment).index;
      draw();
      const tour = get('.desk-tour');
      tour.focus({preventScroll:true});
      tour.scrollIntoView({block:'start'});
      return;
    }
    if (reply==='refund' || reply==='review') {
      if (select.value!=='shortcut') select.value = reply;
      frames = select.value==='shortcut' ? replay('shortcut',reply) : replay(reply);
      index = frames.findIndex(f=>f.state.scene==='confirm')+1;
      button('play').focus({preventScroll:true});
    }
    if (move==='next') index++;
    if (move==='prev') index--;
    if (move==='reset') index=0;
    if (move==='play') {
      if (wasPlaying) return controls();
      if (index===frames.length-1) index=0;
      else index++;
      timer = window.setInterval(()=>{index++;draw();},4500);
    }
    draw();
  },{signal});
  signal.addEventListener('abort',stop,{once:true});
  draw();
}
