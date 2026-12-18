// @ts-check
import { APP, createApp } from './app.mjs';
import { checkConfig, EFFECTS, SHOWS } from './config.mjs';

const defaults = [
  'You work at an airline desk. Respond briefly in the customer’s language.',
  'Use the current buttons to help the customer. Follow each screen’s notes.',
  'For a refund quote, open the booking and select the stated reason. Ask for missing details.',
  'Ask before sending a support message. Only propose payment after explicit customer approval.',
  'Describe proposed actions honestly. Only the airline issues receipts.'
].join('\n');

/** Send editable fields only. The fare rules and argument contracts stay on the server. */
export function template() {
  const {start,scenes}=APP.config;
  return {prompt:defaults,projection:'scene',start,scenes:scenes.map(({id,title,shows,actions})=>({
    id,title,shows,notes:'',actions:actions.map(({params,...a})=>a)
  }))};
}

/** @param {any} value @param {number} limit */
const short=(value,limit)=>typeof value==='string' && value.length<=limit;
/** @param {any} v */
const record=v=>v!==null && typeof v==='object' && !Array.isArray(v);
/** @param {string} message */
const problem=message=>({errors:[message]});

/** Compile a private snapshot. Never accept client code, policies, parameters or approval state.
 * @param {any} draft */
export function compile(draft) {
  if (!record(draft) || !short(draft.prompt,4000) || !short(draft.start,64) ||
      !Array.isArray(draft.scenes) || !draft.scenes.length || draft.scenes.length>24) {
    return problem('Use 1–24 screens and a prompt of up to 4,000 characters.');
  }
  const projection=draft.projection ?? 'scene';
  if(!['scene','actions','press'].includes(projection))return problem('Unknown agent view.');
  const {policy,app}=APP.config;
  const examples=APP.config.scenes.flatMap(s=>s.actions);
  /** @type {import('./config.mjs').SceneSpec[]} */
  const scenes=[];
  /** @type {Record<string,string>} */
  const notes=Object.create(null);
  for (const s of draft.scenes) {
    if (!record(s) || !short(s.id,64) || !short(s.title,80) || !short(s.notes,1200) ||
        typeof s.shows!=='string' || !Object.hasOwn(SHOWS,s.shows) ||
        !Array.isArray(s.actions) || s.actions.length>12) return problem('Check screen type, title, notes and button count (up to 12).');
    notes[s.id]=s.notes;
    const actions=[];
    for (const a of s.actions) {
      if (!record(a) || !short(a.name,64) || !short(a.to,64) || !short(a.label,60) ||
          !short(a.description,400) || typeof a.effect!=='string' || !Object.hasOwn(EFFECTS,a.effect)) {
        return problem('Invalid button on '+s.title+'. Check its name, effect and destination.');
      }
      const {name,label,description,effect,to}=a;
      if (effect==='open_booking' && s.shows!=='booking_list') return problem(s.title+' needs a booking list to open a booking.');
      if (effect==='choose_refund' && s.shows!=='refund_options') return problem(s.title+' needs refund options to calculate a quote.');
      const params=examples.find(b=>b.effect===effect)?.params ?? [];
      actions.push({name,label,description:description || label,effect,to,params});
    }
    scenes.push({id:s.id,title:s.title,shows:s.shows,actions,input:s.shows.startsWith('refund_')?'choices':'text'});
  }
  const config={app,start:draft.start,scenes,policy};
  const errors=checkConfig(config).map(p=>p.where+' · '+p.message);
  if (errors.length) return {errors};
  return {errors,design:{app:createApp(config),notes,prompt:draft.prompt,projection}};
}
