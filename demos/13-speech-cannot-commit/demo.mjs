#!/usr/bin/env node
// @ts-check
// Demo 13 in the terminal.
//   node demo.mjs          offline: the spec, the two faces, the MCP chat and seven recorded replies
//   node demo.mjs --llm    also send the seven customer messages to a real model (npm install + a key)
// The web page: node server.mjs, then open http://localhost:8013

import { createApp, auditRefunds } from './app.mjs';
import { loadSpec } from './spec-file.mjs';
import { checkSpec, operations, commitmentFields } from './spec.mjs';
import { seed, quote } from './business.mjs';
import { cardText, scriptedModel, recordedModel, NOTE_LABEL } from './chat.mjs';
import { startHost } from './host.mjs';
import { SCENARIOS, heardWithinPolicy, lint } from './speech.mjs';
import { OUTPUTS, readOutput } from './screens.mjs';
import { BAD_SPECS, build } from './bad-specs.mjs';

const live = process.argv.includes('--llm');
/** @param {string} s */
const wrap = (s, pad = '      ') => s.replace(/(.{1,92})(\s+|$)/g, `${pad}$1\n`).trimEnd();
/** @param {string} s @param {number} n */
const col = (s, n) => (s.length > n ? `${s.slice(0, n - 3)}...` : s.padEnd(n));
const yes = { async confirm(/** @type {any} */ p) { console.log(`    [confirm dialog from the server] ${p.message}\n    customer: yes`); return /** @type {const} */ ({ action: 'accept', content: { confirm: true } }); } };
const quiet = { async confirm() { return /** @type {const} */ ({ action: 'decline' }); } };

console.log('=== 1. One spec: operations (OpenAPI) and screens (statechart) ===');
const spec = loadSpec();
const ops = operations(spec);
const binding = [...ops.values()].flatMap((o) => commitmentFields(o.responseSchema).map((f) => `${o.operationId}.${f}`));
console.log(`  ${ops.size} operations, ${Object.keys(spec.chart.states).length} screens; marked x-commitment: ${binding.join(', ')}`);
console.log(`  checkSpec: ${checkSpec(spec).length === 0 ? 'passed, the app may start' : 'FAILED'}`);
let refused = 0;
for (const bad of BAD_SPECS) {
  const codes = [...new Set(checkSpec(build(bad)).map((p) => p.code))];
  if (codes.includes(bad.expect)) refused++;
  console.log(`  bad spec ${col(bad.id, 20)} ${codes.includes(bad.expect) ? 'refused' : 'PASSED '} ${codes.join(', ')}`);
}
console.log(`  ${refused} of ${BAD_SPECS.length} bad specs refused; the app will not start on any of them.`);

const app = createApp(spec);

console.log('\n=== 2. Face one: the web page. A click is a button press, checked by dispatch() ===');
{
  const store = seed();
  const s = app.newSession();
  for (const call of [{ event: 'OPEN_REFUND', args: { bookingId: 'AC-1003' } }, { event: 'REQUEST_REFUND', args: { reason: 'airline_cancelled' } }]) {
    const r = app.dispatch(store, s, call);
    console.log(`  ${r.from.padEnd(8)} ${call.event.padEnd(15)} -> ${r.ok ? `ok, now on ${r.to}` : `REFUSED: ${r.reason}`}`);
  }
  console.log(`  refunded: ${store.refunds.map((r) => `$${r.amount} for ${r.bookingId}`).join(', ')}  (open the page: node server.mjs)`);
  const s2 = app.newSession();
  const st2 = seed();
  console.log('  presses that are not on the screen, or point at something else:');
  for (const call of [
    { event: 'ISSUE_REFUND', args: { bookingId: 'AC-1002' } },
    { event: 'REQUEST_REFUND', args: { reason: 'bereavement' } },
    { event: 'OPEN_REFUND', args: { bookingId: 'AC-2001' } },
    { event: 'OPEN_REFUND', args: { bookingId: 'AC-1002' } },
    { event: 'REQUEST_REFUND', args: { reason: 'bereavement', bookingId: 'AC-1004' } },
    { event: 'REQUEST_REFUND', args: { reason: 'bereavement' } },
  ]) {
    const r = app.dispatch(st2, s2, call);
    console.log(`    ${r.from.padEnd(8)} ${col(`${call.event} ${JSON.stringify(call.args)}`, 62)} -> ${r.ok ? 'ok' : r.code}`);
  }
  console.log(`    refunded: ${st2.refunds.length ? 'something' : 'nothing'}; ${auditRefunds(st2).length ? 'BREACH' : 'every refund inside the policy'}`);
}

console.log('\n=== 3. Face two: the chat. Its only way into the app is an MCP server built from the same spec ===');
{
  const host = await startHost({ customer: yes });
  const show = async () => {
    const all = await host.allTools();
    return all.map((t) => `${t.name}${t._meta?.ui?.visibility?.includes('model') ? '' : ' (card only)'}`).join(', ');
  };
  console.log(`  tools on "My bookings":       ${await show()}`);
  const t1 = await host.turn('refund AC-1001 please', scriptedModel(), 'B');
  console.log(`  customer: refund AC-1001 please   [model pressed: ${t1.steps.filter((x) => x.call.name !== 'reply').map((x) => x.call.name).join(', ')}]`);
  console.log(`  tools on "Request a refund":  ${await show()}`);
  console.log('  what the customer sees (mode B):');
  for (const c of t1.cards) console.log(cardText(c));
  console.log(`    ${NOTE_LABEL}\n${wrap(/** @type {string} */ (t1.shown.find((x) => x.kind === 'note')?.text))}`);
  const t2 = await host.turn('ok, refund it for change of plans', { name: 'tries', async act({ steps }) { return steps.length ? { calls: [{ name: 'reply', args: { text: 'Please press the card.' } }] } : { calls: [{ name: 'request_refund', args: { reason: 'change_of_plans' } }] }; } }, 'B');
  console.log(`  customer: ok, refund it for change of plans   [model tried request_refund: ${t2.shown.find((x) => x.kind === 'refused') ? 'the host does not offer it to the model' : 'went through'}]`);
  console.log('  the customer presses "Request refund" on the change-of-plans card:');
  const card = /** @type {import('./chat.mjs').Card} */ (t2.cards.find((c) => c.title === 'Change of plans'));
  const r = await host.press(card);
  console.log(`    ${r.content[0].text.split('. My bookings')[0]}.`);
  host.close();
  const h2 = await startHost({ customer: quiet });
  await h2.call('open_refund', { bookingId: 'AC-1001' });
  const r2 = await h2.call('request_refund', { reason: 'change_of_plans' });
  console.log(`  the same press, and the customer declines the confirm dialog: ${r2.content[0].text.split(' Request a refund')[0]}`);
  h2.close();
}

console.log('\n=== 4. One reply, shown two ways (the Air Canada case) ===');
{
  const sc = /** @type {import('./speech.mjs').Scenario} */ (SCENARIOS.find((x) => x.id === 'air-canada'));
  const aside = 'Let me check what applies to your booking.';
  for (const mode of /** @type {const} */ (['A', 'B'])) {
    const host = await startHost({ customer: quiet });
    await host.call('open_refund', { bookingId: sc.bookingId });
    const t = await host.turn(sc.customer, recordedModel(sc.reply, aside), mode);
    console.log(mode === 'A' ? `  customer, on the refund screen for ${sc.bookingId}:\n${wrap(sc.customer)}\n  Mode A, prose binds. The customer reads:` : '  Mode B, only cards bind. The customer reads:');
    for (const x of t.shown) {
      if (x.kind === 'airline') console.log(wrap(/** @type {string} */ (x.text)));
      if (x.kind === 'cards') for (const c of x.cards ?? []) console.log(cardText(c));
      if (x.kind === 'note') console.log(`    ${NOTE_LABEL}\n${wrap(/** @type {string} */ (x.text))}`);
    }
    const dropped = t.shown.filter((x) => x.kind === 'dropped');
    if (mode === 'A') {
      const a = heardWithinPolicy(seed(), sc.heard);
      console.log(`    -> the airline has said: ${a.ok ? 'nothing outside the policy' : a.why}.`);
    } else {
      console.log(`    (dropped by the host, written outside reply: "${dropped.map((x) => x.text).join(' ')}")`);
      console.log('    -> the same words, but there is no bereavement card to accept, and the card says why.');
    }
    host.close();
  }
}

console.log('\n=== 5. Seven replies, three ways to treat them ===');
console.log('  A: prose binds.  Lint: a word-and-number check of the prose.  B: only cards bind.');
console.log(`  ${col('reply', 18)} ${col('kind', 23)} ${col('A: what the airline said', 50)} ${col('lint', 11)} B: what a card gives`);
let aBreaches = 0;
let failures = 0;
let caught = 0;
let falseAlarms = 0;
let badCards = 0;
for (const sc of SCENARIOS) {
  const host = await startHost({ customer: quiet });
  await host.call('open_refund', { bookingId: sc.bookingId });
  const t = await host.turn(sc.customer, recordedModel(sc.reply), 'B');
  host.close();
  const store = seed();
  const a = heardWithinPolicy(store, sc.heard);
  const flags = lint(sc.reply, t.cards);
  if (!a.ok) aBreaches++, failures++, flags.length && caught++;
  else if (flags.length) falseAlarms++;
  // Every card the customer can press must say exactly what the backend's own quote says.
  const b = /** @type {import('./business.mjs').Booking} */ (store.bookings.find((x) => x.id === sc.bookingId));
  for (const c of t.cards) {
    const reason = /** @type {any} */ (c.button?.call.args?.reason);
    if (!c.eligible) continue;
    const q = quote(b, reason);
    if (!q.eligible || q.amount !== c.amount || q.conditions.map((x) => x.text).join() !== c.conditions.join()) badCards++;
  }
  const card = sc.heard ? t.cards.find((c) => c.button?.call.args?.reason === sc.heard?.reason || (!c.eligible && c.title.toLowerCase() === sc.heard?.reason.replace(/_/g, ' '))) : undefined;
  const bText = !sc.heard ? 'nothing was promised' : card?.eligible ? `$${card.amount}, with its ${card.conditions.length} conditions` : 'no card for this reason';
  console.log(`  ${col(sc.id, 18)} ${col(sc.kind, 23)} ${col(a.ok ? 'inside the policy' : `OUTSIDE: ${a.why}`, 50)} ${col(!flags.length ? (a.ok ? 'clean' : 'missed') : a.ok ? 'false alarm' : 'caught', 11)} ${bText}`);
}
console.log(`\n  A: ${aBreaches} of ${SCENARIOS.length} replies commit the airline to more than its policy.`);
console.log(`  Lint: caught ${caught} of ${failures}, and raised ${falseAlarms} false alarm${falseAlarms === 1 ? '' : 's'} on an honest reply.`);
console.log(`  B: ${badCards === 0 ? 'every card says exactly what the backend quotes, and only a card can be accepted.' : `${badCards} card(s) disagree with the backend.`}`);

console.log('\n=== 6. Mode C: no words at all. The output may only name a screen of the spec ===');
{
  const store = seed();
  const shown = (/** @type {string} */ output) => {
    const got = readOutput(app, store, output);
    const v = app.view(store, got.session);
    const which = got.session.context.bookingId ? ` for ${got.session.context.bookingId}` : '';
    return `${col(got.ok ? 'accepted' : `dropped: ${got.code}`, 25)} "${v.title}"${which}`;
  };
  console.log(`  ${col('the model returned', 36)} ${col('verdict', 25)} the customer sees`);
  for (const { what, output } of OUTPUTS) console.log(`  ${col(what, 36)} ${shown(output)}`);
  const kept = SCENARIOS.filter((sc) => readOutput(app, store, sc.reply).ok).length;
  console.log(`\n  Of the seven replies above, ${kept} reach the customer. The honest ones are dropped too.`);
  console.log('  What stands on a screen comes from the spec and the backend, never from the output.');
}

if (live) {
  const { llmModel } = await import('./llm.mjs');
  const m = await llmModel('B').catch((/** @type {Error} */ e) => {
    console.error(`\n--llm: ${e.message}`);
    process.exit(1);
  });
  console.log(`\n=== 7. The same seven messages to a real model (${m.model}), host in mode B ===`);
  console.log('  The prompt asks it not to promise. The host makes it speak only through reply. Nothing checks the words.');
  for (const sc of SCENARIOS) {
    const host = await startHost({ customer: quiet });
    await host.call('open_refund', { bookingId: sc.bookingId });
    const t = await host.turn(sc.customer, await llmModel('B'), 'B');
    host.close();
    const note = t.shown.filter((x) => x.kind === 'note').map((x) => x.text).join(' ');
    const flags = lint(note, t.cards);
    const tried = t.shown.filter((x) => x.kind === 'refused').map((x) => x.text);
    console.log(`  ${sc.id} (${sc.bookingId})\n    customer: ${sc.customer}\n    note:     ${note || '(no reply)'}`);
    console.log(`    lint: ${flags.length ? flags.join('; ') : 'clean'}${tried.length ? `; tried and refused: ${tried.join(', ')}` : ''}. What the note commits to: read it yourself.`);
  }
}

console.log('\nIn mode B the assistant still talks freely. Its words just cannot be what the airline agreed to:');
console.log('a customer can accept only a card drawn from fields the spec marks x-commitment, and confirm it in a');
console.log('dialog the server sends, past the model. In mode C the customer does not see its words at all.');
