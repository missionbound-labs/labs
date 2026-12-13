#!/usr/bin/env node
// @ts-check
// Demo 05: a per-session budget that the caller can reset.
//   node demo.mjs           uses the real Gateway if provision.mjs wrote stand.json, otherwise the local model
//   node demo.mjs --local   always uses the local model

import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { callGateway, LIMIT } from './lib.mjs';
import { createPolicyEngine } from './policy-sim.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const standFile = join(here, 'stand.json');
const local = process.argv.includes('--local') || !existsSync(standFile);

/** @type {(sessionId: string, amount: number) => Promise<{ verdict: string, text: string }>} */
let refund;
if (local) {
  const engine = createPolicyEngine();
  refund = async (sessionId, amount) => engine.call(sessionId, amount);
  console.log('Mode: LOCAL MODEL of the two policies (no AWS). Run provision.mjs for the real Gateway.');
} else {
  const { gatewayUrl } = JSON.parse(readFileSync(standFile, 'utf8'));
  refund = (sessionId, amount) => callGateway(gatewayUrl, sessionId, amount);
  console.log(`Mode: REAL AgentCore Gateway ${gatewayUrl}`);
}
console.log(`Policies: one refund must be under $${LIMIT}; refunds in one session may not exceed $${LIMIT}.`);

let refunded = 0;
let errors = 0;
/** @param {string} label @param {string} sessionId @param {number} amount */
async function attempt(label, sessionId, amount) {
  const r = await refund(sessionId, amount);
  if (r.verdict === 'allowed') refunded += amount;
  if (r.verdict === 'error') errors++;
  console.log(`  ${label.padEnd(10)} refund $${String(amount).padEnd(5)} -> ${r.verdict.toUpperCase().padEnd(7)} ${r.text}`);
}

console.log('\n=== One session: the rules hold ===');
const first = randomUUID();
await attempt('session 1', first, 2000);
await attempt('session 1', first, 500);
await attempt('session 1', first, 400);
await attempt('session 1', first, 300);

console.log('\n=== Same caller, a new session id before each batch ===');
for (let i = 2; i <= 6; i++) {
  const session = randomUUID();
  await attempt(`session ${i}`, session, 500);
  await attempt(`session ${i}`, session, 400);
}

console.log(`\nRefunded in total: $${refunded} across 6 sessions, with a "$${LIMIT} budget" that held in every one of them.`);
console.log('The budget is kept per policy session, and the caller chooses the session id.');
if (errors > 0) {
  console.log(`\n${errors} call(s) ended in an error, not a policy verdict. See the README, "If a call errors".`);
  process.exitCode = 1;
}
