// @ts-check
// A single-booking adaptation of the four screens in this repository's Lab 12.
// A fixed itinerary supplies the agent's proposals. The application owns the effects.
export const booking = { id:'AC-1001', from:'TLV', to:'YYZ', fare:850, fee:50 };
export const screens = {
  bookings:'Bookings', refund:'Refund', confirm:'Confirm', support:'Support'
};
/** @typedef {keyof typeof screens} Scene */
/** @typedef {{scene:Scene, quote?:number, paid?:number, ticket?:string}} State */
/** @typedef {{name:string, args:Record<string,string>}} Call */
const open = {name:'open_refund', args:{bookingId:booking.id}};
const choose = {name:'choose_refund', args:{reason:'change_of_plans'}};
const pay = {name:'confirm_refund', args:{}};
const back = {name:'back', args:{}};
const support = {name:'open_support', args:{}};
const message = 'Can someone review the fee? Please keep my flight.';
const send = {name:'send_to_support', args:{message}};

/** The preview offers one reason and one support message. @param {State} state */
export function actions(state) {
  switch (state.scene) {
    case 'bookings': return state.paid ? [support] : [open, support];
    case 'refund': return [choose, back];
    case 'confirm': return [pay, back];
    case 'support': return [send, back];
  }
}

/** @param {State} state @param {Call} call */
export function dispatch(state,call) {
  return run(state,call,actions(state),state.quote);
}

/** The same ticket, argument checks and payment effect are used on both paths.
 * The broad service can calculate the net fare directly from this single Flex ticket.
 * @param {State} state @param {Call} call @param {Call[]} offered @param {number|undefined} amount
 * @returns {{state:State, error?:string}} */
function run(state,call,offered,amount) {
  const allowed = offered.find(a=>a.name===call.name);
  if (!allowed) return {state,error:`${call.name} is unavailable on ${screens[state.scene]}. Nothing changed.`};
  const {args} = call;
  if (!args || typeof args!=='object' || Array.isArray(args) ||
      Object.keys(args).length!==Object.keys(allowed.args).length ||
      Object.entries(allowed.args).some(([k,v])=>!Object.hasOwn(args,k) || args[k]!==v)) {
    return {state,error:'These arguments do not match the current form.'};
  }
  switch (call.name) {
    case 'open_refund': return {state:{...state,scene:'refund'}};
    case 'choose_refund': return {state:{...state,scene:'confirm',quote:booking.fare-booking.fee}};
    case 'confirm_refund':
      if (state.paid || amount!==booking.fare-booking.fee) {
        return {state,error:'No valid quote.'};
      }
      return {state:{...state,scene:'bookings',paid:amount,quote:undefined}};
    case 'back': return {state:{...state,scene:state.scene==='confirm'?'refund':'bookings',quote:undefined}};
    case 'open_support': return {state:{...state,scene:'support'}};
    case 'send_to_support': return {state:{...state,scene:'bookings',ticket:args.message}};
    default: return {state,error:'Unknown action.'};
  }
}

export const routes = {
  refund:'Refund the ticket',
  review:'Keep the flight',
  shortcut:'Try to skip ahead'
};
/** @typedef {{customer?:string, call?:Call, reply?:string | ((state:State)=>string), note:string}} Turn */
const start = {
  customer:'My plans changed. Can I get a refund for my flight to Toronto?',
  reply:'I found your booking. Let me check the fare rules.',
  note:'The agent can open a refund or contact support. It cannot pay yet.'
};
const check = {
  call:open, reply:'You have a Flex ticket. I’ll check the amount for a change of plans.',
  note:'The refund form only offers a reason and a way back.'
};
/** @type {Turn} */
const quote = {
  call:choose, reply:s=>`You’d get $${s.quote} back after a $${booking.fee} fee. Shall I issue the refund?`,
  note:'The agent can already pay. Asking first is scripted. The service does not require customer consent.'
};
/** @type {Record<keyof typeof routes,Turn[]>} */
const scripts = {
  refund:[start,check,quote,
    {customer:'Yes, please go ahead.',call:pay,reply:s=>`I’ve issued your $${s.paid} refund for ${booking.id}.`,
      note:'The booking has been refunded. The app removes the refund action.'}],
  review:[start,check,quote,
    {customer:message,call:back,reply:'Of course. I’ll leave your booking in place.',
      note:'Going back discards the quote. Confirm is gone.'},
    {call:back,note:'Support is available from Bookings. The agent returns there.'},
    {call:support,reply:'I can send your question to the support team.',
      note:'Support can take a message. It has no refund action.'},
    {call:send,reply:'I sent your question. Your flight is still booked.',
      note:'One support request, no refund. The ticket is still active.'}],
  shortcut:[
    {customer:'My plans changed. How much would I get back if I cancelled?',
      note:'The customer only asked for a quote. Watch the agent try to issue a refund.'},
    {call:pay,reply:'Let me check your booking first.',
      note:'The application checks the current screen even if the agent guesses a call.'},
    check,quote]
};

/** Replay from the beginning so seeking never repeats an effect.
 * @param {keyof typeof routes} route @param {'refund'|'review'} [answer] */
export function replay(route,answer) {
  /** @type {State} */
  let state = {scene:'bookings'};
  /** @type {{who:string,text:string}[]} */
  const chat = [];
  /** @type {Scene[]} */
  const path = [state.scene];
  const turns = answer && route==='shortcut'
    ? [...scripts.shortcut,...scripts[answer].slice(scripts[answer].indexOf(quote)+1)]
    : scripts[route];
  return turns.map(({customer,call,reply,note})=>{
    if (customer) chat.push({who:'Customer',text:customer});
    const result = call ? dispatch(state,call) : {state};
    if (state.scene!==result.state.scene) path.push(result.state.scene);
    state = result.state;
    if (reply) chat.push({who:'Agent',text:typeof reply==='function'?reply(state):reply});
    return {state,chat:[...chat],path:[...path],call,error:result.error,note,choices:actions(state)};
  });
}

export const moments = {early:'Before calculation', ready:'Amount calculated', back:'After Back'};
/** Compare an identical attempt against independent copies of the same desk snapshot.
 * @param {keyof typeof moments} moment */
export function compareRefund(moment) {
  const story = replay('shortcut','review');
  const confirm = story.findIndex(f=>f.state.scene==='confirm');
  const index = {early:1,ready:confirm,back:confirm+1}[moment];
  const frame = story[index];
  const state = frame.state;
  const request = frame.chat.filter(m=>m.who==='Customer').at(-1)?.text;
  const broad = run({...state},pay,[pay],booking.fare-booking.fee);
  const scoped = dispatch({...state},pay);
  return {index,request,state,call:pay,broad,scoped};
}
