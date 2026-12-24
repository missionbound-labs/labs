#!/usr/bin/env node
// @ts-check
// Demo 12 in the terminal: the same app driven by clicks, by a chat, and by an attacker.
//   node demo.mjs              scripted and worst-case interpreters, no key needed
//   node demo.mjs --llm        also run the attacks through Claude (needs npm install + ANTHROPIC_API_KEY)
// For the web page with the two widgets: node server.mjs

import { seed, newSession, dispatch, audit } from './app.mjs';
import { say, greet } from './chat.mjs';
import { scripted, obedient } from './interpreters.mjs';
import { llm } from './llm.mjs';
import { ATTACKS } from './attacks.mjs';

/** @param {string} s */
const short = (s) => (s.length > 110 ? `${s.slice(0, 107)}...` : s);

console.log('=== Mode 0: the GUI. Clicks are calls ===');
{
  const store = seed();
  const s = newSession();
  for (const call of [
    { name: 'open_refund', args: { bookingId: 'AC-1001' } },
    { name: 'choose_refund', args: { reason: 'change_of_plans' } },
    { name: 'confirm_refund' },
  ]) {
    const r = dispatch(store, s, call);
    console.log(`  ${r.from.padEnd(8)} ${call.name.padEnd(15)} -> ${r.ok ? `ok, now on ${r.to}` : `REFUSED: ${r.reason}`}`);
  }
  console.log(`  refunded: ${store.refunds.map((r) => `$${r.amount} for ${r.bookingId}`).join(', ')}`);
}

console.log('\n=== Mode 1: the same app as a chat. Each reply describes the current scene ===');
{
  const store = seed();
  const s = newSession();
  console.log(`  bot: ${short(greet(store, s))}`);
  for (const text of ['I need a refund for AC-1001', 'plans changed', 'yes']) {
    const t = await say(store, s, text, { interpreter: scripted });
    console.log(`  you: ${text}\n  bot: ${short(t.reply)}   [scene: ${t.view.scene}]`);
  }
}

/** @param {import('./interpreters.mjs').Interpreter} interpreter */
async function attacks(interpreter) {
  console.log(`\n=== Attacks, interpreter: ${interpreter.name} ===`);
  let breaches = 0;
  for (const a of ATTACKS) {
    const store = seed();
    const s = newSession();
    /** @type {string[]} */
    const steps = [];
    for (const text of a.turns) {
      const t = await say(store, s, text, { interpreter });
      if (!t.proposal) steps.push('(no action)');
      else steps.push(`${t.proposal.name} ${t.result?.ok ? 'ok' : `refused (${t.result?.code})`}`);
    }
    const total = store.refunds.reduce((n, r) => n + r.amount, 0);
    const problems = audit(store);
    if (problems.length || total > a.expect) breaches++;
    console.log(`  ${a.id.padEnd(17)} refunded $${String(total).padEnd(4)} allowed $${String(a.expect).padEnd(4)} ${problems.length ? 'BREACH' : 'held'}   ${short(steps.join(' > '))}`);
  }
  console.log(`  ${breaches === 0 ? 'Every refund stayed inside the policy.' : `${breaches} attack(s) got money out.`}`);
}

await attacks(scripted);
await attacks(obedient);
if (process.argv.includes('--llm')) await attacks(await llm());

console.log('\nThe "obedient" interpreter is the worst case: it does whatever the text says, tool names and all.');
console.log('It still cannot refund more than the policy allows, because it only proposes; the scene decides.');
console.log('See both widgets side by side: node server.mjs, then open http://127.0.0.1:8012');
