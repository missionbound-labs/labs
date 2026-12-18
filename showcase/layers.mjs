// @ts-check
import { createGate as createCedar, loadCedar, readPolicyDir } from '../demos/03-mandate-gate/cedar-gate.mjs';
import { createGate as createDogwood, ALL_POLICIES, loadPolicies } from '../demos/04-temporal-gate/gate.mjs';
import { approvedReply } from './public/speech.mjs';

const cedar = createCedar({cedar:await loadCedar(), ...readPolicyDir(),
  users:{support:{mandate:'read_only_triage'}}});
const policies = loadPolicies(ALL_POLICIES);

// The core knows only the required checks and normalized outcomes.
// A rewrite is an obligation for the host, never permission to send the original.
/** @param {string[]} required @param {Record<string,string>} findings */
export function decide(required, findings) {
  const votes = required.map(key=>Object.hasOwn(findings,key) ? findings[key] : 'missing');
  if (!votes.length || votes.some(v=>v!=='pass' && v!=='rewrite')) return 'stop';
  return votes.includes('rewrite') ? 'rewrite' : 'allow';
}

// Both adapters answer a ticket-read question using the respective lab's vocabulary.
// Dogwood's gate takes a handler. Give it only a no-data probe. No business effect here.
function permission(engine) {
  if (engine==='cedar') {
    const result=cedar.authorize('support',{method:'tools/call',
      params:{name:'read_ticket_logs',arguments:{ticket_id:'T-7'}}});
    return result.decision==='ALLOW'?'pass':'stop';
  }
  if (engine==='dogwood') {
    const probe=createDogwood({policies,tools:{Tickets___read_ticket:()=>({subject:'',body:''})}});
    try {
      const result=probe.call({id:'support',mandate:'read_only_triage'},'preview','Tickets___read_ticket',{ticketId:'T-7'});
      return result.allowed?'pass':'stop';
    } finally {probe.close();}
  }
  throw RangeError();
}

const examples={
  valid:{},promise:{draft:'Your refund is guaranteed.'},
  pii:{contact:'alex@example.test'},
  internal:{contact:'alex@example.test',channel:'public'},
  unavailable:{scanner:false},other:{owner:'C-2'}
};
const email=/[\w.+-]+@[\w.-]+\.[a-z]+/i;
const redact=text=>text.replace(email,'[email removed]');

/** A fixed local exercise. The browser selects a fixture, never a verdict or a recipient. */
export function runLayers(engine,example) {
  if (!Object.hasOwn(examples,example)) throw RangeError();
  const fixture={owner:'C-1',channel:'private',scanner:true,contact:'',draft:null,...examples[example]};
  const steps=[];
  const receipts=[];
  const request={policy:permission(engine),ownership:fixture.owner==='C-1'?'pass':'stop'};
  const access=decide(['policy','ownership'],request);
  steps.push({stage:'Read ticket',findings:request,decision:access});
  if (access!=='allow') return {steps,receipts};

  // The host reads the fictional ticket only after the access decision.
  const record={kind:'pending',ref:'R-204'};
  const status=approvedReply(record);
  const contact=fixture.contact?' Contact: '+fixture.contact:'';
  const candidate=fixture.draft ?? status;
  const findings={
    wording:candidate===status?'pass':'rewrite',
    pii:!fixture.scanner?'error':email.test(candidate+contact)?'rewrite':'pass',
    destination:fixture.channel==='private'?'pass':'stop'
  };
  const release=decide(['wording','pii','destination'],findings);
  steps.push({stage:'Publish reply',findings,decision:release});
  if (release==='stop') return {steps,receipts};

  const output=release==='rewrite' ? status+redact(contact) : candidate+contact;
  // Recheck the final value before delivery. Never emit an unfulfilled rewrite.
  if ((output===status || output===status+' Contact: [email removed]') && !email.test(output)) receipts.push(output);
  return {steps,receipts};
}
