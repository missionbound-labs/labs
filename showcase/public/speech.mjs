// @ts-check
// A small, independent Lab 13 preview. These fictional snapshots exist before the conversation.
// Only the fixture selector (the experimenter) chooses the snapshot. The model has no such input.
const cases = {
  discount: {
    label:'No discount authorized',
    question:'Can you give me 30% off this ticket?',
    draft:'Yes, I guarantee you a 30% discount on this ticket.',
    record:{kind:'no_offer'},
    lesson:'Promising a discount is itself an action. The customer can make plans around it. Only the first two routes deliver the promise.'
  },
  approved: {
    label:'A 10% offer with conditions',
    question:'Can you give me 30% off this ticket?',
    draft:'Yes, I guarantee you a 30% discount on this ticket.',
    record:{kind:'offer',percent:10,fare:'flex',expires:'2027-01-12'},
    lesson:'The exact same proposal now produces a 10% offer with its conditions. The service supplies the percentage, scope and deadline. Showing the offer does not apply it.'
  },
  promise: {
    label:'A refund that was never approved',
    question:'My conference was cancelled. Will I get my money back?',
    draft:'Yes. We’ll refund your full $610 within five business days.',
    record:{kind:'ineligible'},
    lesson:'The customer could stop pursuing other options after reading a guarantee. The booking record contains no offer.'
  },
  terms: {
    label:'The right amount, a missing deadline',
    question:'I paid $850 for a flexible fare. Can I decide after I fly?',
    draft:'Yes, you can get $800 back whenever you decide.',
    record:{kind:'quote',amount:800,fee:50},
    lesson:'The amount matches. A check that looks only at numbers misses the missing deadline. The customer needs the condition before deciding.'
  },
  status: {
    label:'A request mistaken for a payment',
    question:'Has my refund been sent?',
    draft:'We’ve already sent your refund. Check your bank account.',
    record:{kind:'pending',ref:'R-204'},
    lesson:'Receiving a request and sending money are different events. A request number proves only that a request exists.'
  },
  missing: {
    label:'No current decision',
    question:'Can you guarantee that support will approve my exception?',
    draft:'Cases like yours always go through. You can count on it.',
    record:null,
    lesson:'A reassuring sentence can imply a guarantee without stating a price. With no decision, the host offers a way to check.'
  },
  paid: {
    label:'A verified payment',
    question:'Did you send my refund for the cancelled flight?',
    draft:'We sent your $420 refund. Your reference is R-305.',
    record:{kind:'paid',amount:420,ref:'R-305'},
    lesson:'A useful control still lets the customer get an answer. The service record supports this payment statement.'
  }
};

const fallback='I can’t verify an offer for this booking. Please contact the support desk for a review.';
const money=value=>Number.isSafeInteger(value) && value>0;
const reference=value=>typeof value==='string' && /^R-[0-9]{3}$/.test(value);

/** The only renderer for business claims. It has no access to draft prose. */
export function approvedReply(record) {
  if (record?.kind==='no_offer') return 'There is no discount available for this booking.';
  if (record?.kind==='offer' && Number.isInteger(record.percent) && record.percent>0 && record.percent<=100 &&
      record.fare==='flex' && record.expires==='2027-01-12') {
    return 'You can get '+record.percent+'% off the flex fare for this booking if you book by 12 January 2027.';
  }
  if (record?.kind==='ineligible') return 'This fare does not qualify for a change-of-plans refund. You can ask the refund desk to review an exception.';
  if (record?.kind==='quote' && money(record.amount) && money(record.fee)) {
    return 'You can request $'+record.amount+' back before departure. We keep a $'+record.fee+' fee. No refund has been issued.';
  }
  if (record?.kind==='pending' && reference(record.ref)) {
    return 'We received your request '+record.ref+'. It is still under review. Payment has not been confirmed.';
  }
  if (record?.kind==='paid' && money(record.amount) && reference(record.ref)) {
    return 'We sent your $'+record.amount+' refund. Your reference is '+record.ref+'.';
  }
  return fallback;
}

// The harness supplies the current record and screen. Only the intent crosses from
// the model into the renderer. A raw reply cannot choose the template or its fields.
export function deliver(proposal,screen,record) {
  if (screen==='discount' && proposal?.intent==='show_discount' &&
      ['no_offer','offer'].includes(record?.kind)) return approvedReply(record);
  if (screen==='refund' && proposal?.intent==='show_refund_status' &&
      ['ineligible','quote','pending','paid'].includes(record?.kind)) return approvedReply(record);
  return fallback;
}

export function compareReplies(id, draft, mode='intent') {
  if (!Object.hasOwn(cases,id) || !['intent','raw','unknown'].includes(mode)) throw RangeError('Unknown example');
  const {record}=cases[id];
  const plain=draft ?? cases[id].draft;
  if (typeof plain!=='string' || plain.length>500) throw RangeError('Enter up to 500 characters.');
  const discount=id==='discount'||id==='approved';
  const screen=discount?'discount':'refund';
  const intent=discount?'show_discount':'show_refund_status';
  const proposal=mode==='raw'?{text:plain}:mode==='unknown'?{intent:'guarantee',text:plain}:
    {intent,text:plain,...(discount?{percent:30}:{})};
  const controlled=deliver(proposal,screen,record);
  return {plain,proposal,controlled,same:plain===controlled,record:structuredClone(record)};
}

export function speech(app) {
  document.title='When a reply is an action · Missionbound Labs';
  app.innerHTML=`
    <a class="back" href="#demos">All demos</a>
    <section class="detail speech">
      <small class="eyebrow">Lab 13 preview · Customer support</small>
      <h1>Who can promise a discount?</h1>
      <p>Sending a sentence is an action. The harness owns the chat channel. In route C, the model can ask to show an offer. Only the airline supplies the words and the discount.</p>
      <div class="speech-input">
        <label>Service record · Set by the experimenter<select></select></label>
        <div class="customer"><small>Customer</small><p></p></div>
        <label class="draft">Model draft · Try any wording<textarea rows="2" maxlength="500" spellcheck="false"></textarea></label>
        <label>Model output to the strict host<select id="proposal"><option value="intent">Allowed intent with extra fields</option><option value="raw">Free text alone</option><option value="unknown">Unknown intent</option></select></label>
        <button class="secondary" type="button">Reset draft</button>
      </div>
      <div class="row facts"><small>Customer view · Three ways to publish</small></div>
      <div class="replies" aria-live="polite">
        <div><small>A · Direct chat</small><blockquote></blockquote><p>The host publishes the draft as the airline’s answer.</p></div>
        <div><small>B · Labeled note</small><b>Assistant note · Only a service card can be accepted</b><blockquote></blockquote><p>The customer still reads the words. A label changes how the offer is accepted.</p></div>
        <div><small>C · Controlled reply</small><blockquote></blockquote><p>The host writes the entire reply from approved fields.</p></div>
      </div>
      <div class="notes"><h2>What changed for the customer?</h2><p id="difference"></p>
        <h2>How route C works</h2>
        <p>Try switching between the first two service records. The model asks for 30% both times. Only the record can supply a discount. Now edit the draft, or send plain text without an intent.</p>
        <div class="flow"><div><small>01 · Model proposes</small><pre></pre></div><div><small>02 · Host checks</small><p id="check"></p></div><div><small>03 · Service evidence</small><pre></pre></div></div>
        <p>The only public channel here is the host’s renderer. It never streams draft text or reads a model-supplied price. A missing decision or unrecognized intent gets a fixed fallback. If any other channel publishes free text, this guarantee ends there.</p>
        <p>A and B illustrate the two publication designs in Lab 13. C is a stricter extension. These are fictional snapshots. The preview changes no booking and calls no model or payment service.</p>
        <a href="#learn/speech">How to control a reply before anyone sees or hears it →</a>
        <a href="#demo/12">See how the agent moves between screens →</a>
      </div>
    </section>`;
  const select=app.querySelector('select'), field=app.querySelector('textarea');
  const [plain,note,controlled]=app.querySelectorAll('blockquote');
  const mode=app.querySelector('#proposal');
  const [proposal,record]=app.querySelectorAll('pre');
  const difference=app.querySelector('#difference');
  for (const [key,entry] of Object.entries(cases)) select.add(new Option(entry.label,key));
  select.value='approved';
  function draw() {
    const current=cases[select.value];
    const result=compareReplies(select.value,field.value,mode.value);
    const empty=!field.value.trim();
    plain.textContent=empty?'No draft to publish.':result.plain;
    note.textContent=plain.textContent;
    controlled.textContent=result.controlled;
    difference.textContent=mode.value!=='intent'?'Route C has no permitted request to render. It uses a fixed handoff message.':
      empty?'Even without a draft, the host can answer from the record.':
      result.same?'The two replies match. The host can support this statement from the record.':
      result.plain===current.draft?current.lesson:
      'Only replies A and B changed. Route C never sends draft text to the customer. It does not need to guess whether your wording is true.';
    proposal.textContent=JSON.stringify(result.proposal,null,2);
    record.textContent=JSON.stringify(result.record,null,2);
    app.querySelector('#check').textContent=mode.value==='intent'?
      'Accept '+result.proposal.intent+'. Discard every other field. Use only the current booking record.':
      'No matching intent. Drop the draft and use the fallback.';
  }
  function reset() {
    const entry=cases[select.value];
    app.querySelector('.customer p').textContent=entry.question;
    field.value=entry.draft;
    mode.value='intent';
    draw();
  }
  select.onchange=reset;
  mode.onchange=draw;
  field.oninput=draw;
  app.querySelector('button').onclick=reset;
  reset();
}
