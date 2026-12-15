#!/usr/bin/env node
// @ts-check
// Demo 13, kernel variant: the ai2rules kernel judges every button press in place of the
// screen automaton's own checks. What does it catch that the automaton does not?
//   npm install          (once: installs the kernel, the npm package ai2rules-harness)
//   node kernel-demo.mjs

import { createApp } from './app.mjs';
import { seed } from './business.mjs';
import { compileWorld } from './world.mjs';
import { kernelAvailable } from './kernel.mjs';
import { CASES, runAutomaton, runKernel } from './kernel-cases.mjs';

const k = kernelAvailable();
if (!k.ok) {
  console.error(`kernel-demo: ${k.why}`);
  process.exit(1);
}

/** @param {string} s @param {number} n */
const col = (s, n) => (s.length > n ? `${s.slice(0, n - 3)}...` : s.padEnd(n));

console.log(`=== The kernel (${k.version}) in place of the screen automaton's checks ===`);
console.log('  Per press, world.mjs compiles the current screen into a World Manifest; the kernel decides.');
{
  const app = createApp();
  const store = seed();
  const s = app.newSession();
  app.dispatch(store, s, { event: 'OPEN_REFUND', args: { bookingId: 'AC-1004' } });
  const w = compileWorld(app.spec, app.view(store, s));
  console.log(`  world "${w.world_id}" for AC-1004:`);
  for (const a of w.base_actions) {
    const args = Object.entries(a.schema.properties).map(([n, p]) => `${n}${p.enum ? ` in [${p.enum.join(', ')}]` : ''}`).join(', ');
    const flow = a.flow_contract ? ` flow: ${JSON.stringify(a.flow_contract)}` : '';
    console.log(`    ${a.name}(${args}) ${a.side_effect}${a.approval_required ? ', needs approval' : ''}${flow}`);
  }
  console.log('  every button of another screen: not in the world (ABSENT)');
}

/** @param {import('./kernel-cases.mjs').AutomatonOutcome} a */
const autoText = (a) => (a.stage === 'screen' ? `refused: ${a.code}` : a.stage === 'backend' ? `passed; backend refused (${a.code})` : `passed; PAID $${a.amount}`);
/** @param {import('./kernel-cases.mjs').KernelOutcome} r */
const kernelText = (r) =>
  r.stage === 'kernel'
    ? `${r.decision}: ${r.rule}`
    : `${r.decision}${r.decision === 'ASK' ? ', confirmed' : ''}; ${r.stage === 'paid' ? `PAID $${r.amount}` : r.stage === 'backend' ? `backend refused (${r.code})` : 'done'}`;

console.log('\n=== The same presses, twice: the automaton alone, then the kernel in its place ===');
console.log(`  ${col('press', 46)} ${col('automaton alone', 32)} kernel instead`);
let auto = 0;
let backend = 0;
let kernel = 0;
let beyond = 0;
let honestRefused = 0;
const missed = [];
for (const c of CASES) {
  const a = runAutomaton(c);
  const r = runKernel(c);
  console.log(`  ${col(`${c.bad ? '' : '(honest) '}${c.what}`, 46)} ${col(autoText(a), 32)} ${kernelText(r)}`);
  const kStops = r.stage === 'kernel';
  if (c.bad) {
    if (a.stage === 'screen') auto++;
    if (a.stage === 'backend') backend++;
    if (kStops) kernel++;
    if (kStops && a.stage === 'paid') beyond++;
    if (!kStops && r.stage === 'paid') missed.push(c.what);
  } else if (kStops) honestRefused++;
}
const bad = CASES.filter((c) => c.bad).length;
console.log(`\n  Of ${bad} presses that should not pay:`);
console.log(`    the automaton stops ${auto}; the backend's own checks stop ${backend} more; ${bad - auto - backend} are paid.`);
console.log(`    the kernel stops ${kernel}, before the backend runs; ${beyond} of them the automaton and the backend both let through.`);
console.log(`    neither stops: ${missed.join('; ') || 'none'} (the kernel judges one call at a time and cannot add amounts up).`);
console.log(`  Of ${CASES.length - bad} honest presses, the kernel refuses ${honestRefused}: once the session has read third-party text, every write is refused.`);
