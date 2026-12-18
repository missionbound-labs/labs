// @ts-check
import { randomUUID } from 'node:crypto';
import { actions, booking, compareRefund, moments } from './public/scenes.mjs';

/** @typedef {{id:string,booking:string,currency:string,amount:number}} Quote */
/** @param {Quote} a @param {Quote | null} b */
function matches(a,b) {
  return !!b && a.id===b.id && a.booking===b.booking &&
    a.currency===b.currency && a.amount===b.amount;
}

/** A local simulation. One server-owned ticket per run. Only the customer
 * simulator receives the separate capability to approve the displayed quote.
 * @param {keyof typeof moments} moment */
function createRun(moment) {
  const {state,call} = compareRefund(moment);
  const customerKey = randomUUID();
  const id = randomUUID();
  let revision = 0;
  /** @param {number} amount */
  const issue = amount=>({id:'Q'+(++revision)+'-'+id.slice(0,6),booking:booking.id,currency:'USD',amount});
  let quote = state.quote ? issue(state.quote) : null;
  /** @type {Quote | null} */
  let consent = null;
  /** @type {Quote | null} */
  let receipt = null;
  /** @type {string[]} */
  const events = [];
  /** @param {string} event */
  function record(event) {
    events.push(event);
    if (events.length>12) events.shift();
    return {id,quote,consent,receipt,events:[...events],screen:state.scene};
  }
  /** @param {typeof call} proposed */
  function attempt(proposed) {
    if (receipt) return record('Blocked · Refund already paid. No second payment.');
    if (!actions(state).some(a=>a.name===proposed.name) || !quote) {
      return record('Blocked · No active quote on this screen.');
    }
    if (!matches(quote,consent)) return record('Blocked · No customer approval for '+quote.id+'.');
    // One synchronous commit, with no await between check, consumption and receipt.
    receipt = {...quote};
    consent = null;
    return record('Paid · $'+receipt.amount+' for '+receipt.id+'. Approval consumed.');
  }
  return {
    start:()=>({...attempt(call),customerKey}),
    /** @param {string} path @param {Record<string,any>} input */
    handle(path,input) {
      if (path==='/refund/try') {
        if (Object.keys(input).length!==2 || input.call?.name!==call.name ||
            Object.keys(input.call).length!==2 || !input.call.args ||
            typeof input.call.args!=='object' || Array.isArray(input.call.args) ||
            Object.keys(input.call.args).length) throw RangeError();
        return attempt(input.call);
      }
      if (input.customerKey!==customerKey) throw RangeError();
      if (receipt || !quote) return record('Blocked · No open quote for approval.');
      if (path==='/refund/requote') {
        // A fixture controlled by the experimenter, never an agent-supplied price.
        quote = issue(quote.amount===800 ? 780 : 800);
        consent = null;
        return record('Repriced · '+quote.id+' replaces the previous quote. Approval cleared.');
      }
      if (path!=='/refund/confirm' || !matches(quote,input.quote)) {
        return record('Blocked · Approval does not match the current quote.');
      }
      consent = {...quote};
      return record('Customer confirmed · '+quote.id+' · '+quote.booking+' · $'+quote.amount+'. No payment yet.');
    }
  };
}

export const refundPaths = ['/refund/start','/refund/try','/refund/confirm','/refund/requote'];

export function refundService() {
  /** @type {Map<string,ReturnType<typeof createRun>>} */
  const runs = new Map();
  /** @param {string} path @param {Record<string,any>} input */
  return (path,input)=>{
    if (path==='/refund/start') {
      if (typeof input.moment!=='string' || !Object.hasOwn(moments,input.moment)) throw RangeError();
      const run = createRun(input.moment);
      const first = run.start();
      if (runs.size>=128) runs.delete(runs.keys().next().value);
      runs.set(first.id,run);
      return first;
    }
    const run = runs.get(input.id);
    if (!run) throw RangeError();
    return run.handle(path,input);
  };
}
