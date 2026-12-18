// @ts-check
import {booking, replay, routes, screens} from './scenes.mjs';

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
      <div class="ticket-sub">$${fare} fare − $${fee} fee · Awaiting confirmation</div>`;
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

/** @param {HTMLElement} root @param {AbortSignal} signal */
export function mountDesk(root,signal) {
  root.innerHTML = `<div class="desk">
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
  let frames = replay('refund');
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
    get('pre').textContent = 'Route so far\n'+path.map(id=>screens[id]).join(' → ')+
      '\n\nAgent view\n'+JSON.stringify({screen:state.scene,booking,quote:state.quote,paid:state.paid,actions:choices},null,2)+
      '\n\nApplication trace\n'+JSON.stringify({proposed:call,error,added,removed},null,2);
    controls();
  }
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
