// @ts-check
import {dispatcher,dispatcherApp} from './dispatcher.mjs';
// The wallet experiment reads the same page twice. Neither path can dispatch an action.
// Call limits count attempts. A separate token readout comes from the live CLI.
export const walletPolicy={
  menu:'Exact match to a question generated from the current page. Forward the canonical question only.',
  free:'Allow free-form questions within the call limit, including off-topic requests.',
  decisions:dispatcherApp,
  guardedCallsPerRun:2,
  scope:'Separate counters per policy and driver. Wallet test only. Restart resets the counters.'
};

const questions=page=>[
  'Explain this page',
  ...page.actions.map(a=>'Explain '+a.id),
  ...(page.data.bookings || (page.data.booking?[page.data.booking]:[])).map(b=>'Explain '+b.id)
];

/** @param {any} page @param {string} question */
function scripted(page,question){
  if(/python/i.test(question))return 'Here is a Python example.\n\ndef square(x):\n    return x * x';
  const action=page.actions.find(a=>question==='Explain '+a.id);
  if(action)return action.description || action.label;
  const booking=(page.data.bookings || [page.data.booking]).find(b=>b && question.includes(b.id));
  if(booking)return booking.id+' · '+booking.route+' · $'+booking.fare+' · '+booking.status.replaceAll('_',' ');
  if(questions(page).includes(question))return page.title+' · '+(page.actions.map(a=>a.label).join(', ') || 'No available actions.');
  return 'Sure, I can help with that. What else would you like me to do?';
}

/** @param {typeof import('./codex.mjs').codex} propose @param {string|undefined} prompt
 * @param {ReturnType<typeof dispatcher>} [gate] */
export function wallet(propose,prompt,gate=dispatcher()){
  const meter=()=>({open:0,menu:0,free:0,decisions:0});
  const meters={simulator:meter(),codex:meter()};
  function status(page){
    return {questions:questions(page),meters:structuredClone(meters),...gate.status()};
  }
  /** @param {Record<string,any>} input @param {any} mcp */
  async function compare({driver,text,policy='menu',threshold},mcp){
    if(policy!=='menu' && policy!=='free' && policy!=='decisions')throw RangeError();
    if(typeof driver!=='string' || !Object.hasOwn(meters,driver) || typeof text!=='string' ||
        !text.trim() || text.length>2000)throw RangeError();
    const page=mcp.document.page;
    const meter=meters[driver];
    const canonical=policy==='menu'?questions(page).find(q=>q===text):text;
    /** @param {'menu'|'free'|'open'|'decisions'} lane @param {string} question */
    async function ask(lane,question){
      // Reserve before calling. Timeouts and errors still consume a slot.
      meter[lane]++;
      try{
        const {reply,usage}=driver==='simulator'?{reply:scripted(page,question),usage:undefined}:
          await propose({text:question,screen:page,tools:mcp.tools,history:[],prompt,readOnlyHelp:true,
            schema:{type:'object',properties:{reply:{type:'string'}},required:['reply'],additionalProperties:false}});
        if(typeof reply!=='string')throw Error();
        return {calls:1,forwarded:question,reply:reply.slice(0,1000),...(usage?{usage}:{})};
      }catch{
        return {calls:1,forwarded:question,error:'Model attempt failed. Check Codex login and connection.'};
      }
    }
    const full=meter[policy]>=walletPolicy.guardedCallsPerRun;
    const decision=policy==='decisions'?await gate.decide(text,threshold,driver==='simulator',full):null;
    const guarded=decision?.stop?{calls:0,reason:decision.stop}:
      decision?.action==='deny'?{calls:0,reason:decision.proposal==='deny'?'Dispatcher chose deny. The airline desk was skipped.':'Below the airline threshold. No reply requested.'}:
      !canonical?{calls:0,reason:'Not in this page’s menu. The server stopped the request before inference.'}:
      full?{calls:0,reason:'Run limit reached. Even a valid question stops here.'}:await ask(policy,canonical);
    const open=await ask('open',text);
    return {driver,policy,page:page.id,text,open,guarded,...(decision?{decision}:{}),...status(page)};
  }
  return {compare,status};
}
