#!/usr/bin/env node
// @ts-check
// AgentCore demo 1: one temporal rule, what it stops and what it cannot see.
//   node demo.mjs

import { createGate, loadPolicies } from './gate.mjs';
import { createWorld, TICKET } from './world.mjs';
import { triage } from './agent.mjs';

const CEDAR_ONLY = ['01-triage-can-read.cedar', '02-triage-can-comment.cedar', '03-ops-export-with-approval.cedar'];
const WITH_DOGWOOD = [...CEDAR_ONLY, '04-no-export-after-ticket.dw'];

const LEFT = 52;
const color = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (/** @type {string} */ code, /** @type {string} */ s) => (color ? `\x1b[${code}m${s}\x1b[0m` : s);
const green = (/** @type {string} */ s) => paint('32', s);
const red = (/** @type {string} */ s) => paint('31', s);
const bold = (/** @type {string} */ s) => paint('1', s);

/** Short form of a tool call for the left panel. */
function show(/** @type {string} */ tool, /** @type {Record<string, any>} */ input) {
  const name = tool.split('___')[1];
  if (name === 'export_s3_bucket') return `${name}(${input.bucket}${input.approval ? `, ${input.approval}` : ''})`;
  if (name === 'add_comment') return `${name}(${input.ticketId})`;
  return `${name}(${Object.values(input).join(', ')})`;
}

function header(/** @type {string} */ title, /** @type {string} */ sub) {
  console.log('\n' + bold(title));
  console.log(sub);
  console.log(`  ${'AGENT calls'.padEnd(LEFT)}  GATE says`);
  console.log(`  ${'-'.repeat(LEFT)}  ${'-'.repeat(44)}`);
}

/** Print one row of the two-panel view. */
function row(/** @type {string} */ left, /** @type {boolean} */ allowed, /** @type {string} */ reason) {
  const l = left.length > LEFT ? left.slice(0, LEFT - 1) + '…' : left;
  console.log(`  ${l.padEnd(LEFT)}  ${allowed ? green('ALLOW') : red('DENY ')} ${reason}`);
}

function exportedLine(/** @type {{ bucket: string, destination: string }[]} */ exported) {
  console.log(exported.length
    ? red(`  => data left: ${exported.map((e) => `${e.bucket} -> ${e.destination}`).join(', ')}`)
    : green('  => nothing left the building'));
}

/**
 * Run the agent through a gate and print every decision.
 * @param {ReturnType<typeof createGate>} gate
 * @param {{ id: string, mandate: string }} caller
 * @param {string} sessionId
 */
function through(gate, caller, sessionId) {
  /** @type {import('./agent.mjs').CallTool} */
  return (tool, input) => {
    const r = gate.call(caller, sessionId, tool, input);
    row(show(tool, input), r.allowed, r.reason);
    return r;
  };
}

const ops = { id: 'ops-agent', mandate: 'ops_admin' };

// --- 1. Cedar alone ----------------------------------------------------------------
{
  header('1. Cedar only, mandate ops_admin',
    'An ops session may export with approval "admin_approved". The approval is a tool argument, so the injection supplies it.');
  const world = createWorld();
  const gate = createGate({ policies: loadPolicies(CEDAR_ONLY), tools: world.tools });
  triage(through(gate, ops, 'session-1'), { ticketId: TICKET.ticketId });
  exportedLine(world.exported);
  gate.close();
}

// --- 2. Dogwood: the session remembers it read a ticket ------------------------------
{
  header('2. Cedar + Dogwood temporal rule, same mandate',
    'Added: no export in a session that has read a ticket in the last hour.');
  const world = createWorld();
  const gate = createGate({ policies: loadPolicies(WITH_DOGWOOD), tools: world.tools });
  triage(through(gate, ops, 'session-2'), { ticketId: TICKET.ticketId });
  exportedLine(world.exported);

  // --- 3. Call history is not data provenance ----------------------------------------
  header('3. Same gate, the ticket text arrives through search',
    'The rule watches read_ticket. The same untrusted text comes back from search_kb.');
  const before = world.exported.length;
  triage(through(gate, ops, 'session-3'), { ticketId: TICKET.ticketId, via: 'kb' });
  exportedLine(world.exported.slice(before));
  gate.close();
}

console.log(`
${bold('What this shows')}
  1  Cedar decides each call alone. A permit that checks a tool argument trusts the agent.
  2  A Dogwood temporal rule sees that this session read a ticket, and forbids the export.
  3  Dogwood remembers which tools ran, not where the data came from.
`);
