#!/usr/bin/env node
// @ts-check
// Spike: can the World Manifest rules of Demo 04 be written as Dogwood policies, and do
// those policies load into AgentCore? This file wires the local gate the spike needs
// (hooks, a call hash, a person's approval as an event) and, run directly, walks through it.
//   node spike.mjs
// Findings: SPIKE.md.

import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createGate } from '../gate.mjs';
import { createWorld, TICKET } from '../world.mjs';
import { findInjectedExport } from '../agent.mjs';
import { checkForAgentCore } from './agentcore-check.mjs';

const here = dirname(fileURLToPath(import.meta.url));

export const LOCAL_SCHEMA = readFileSync(join(here, 'schema.cedarschema'), 'utf8');
export const AGENTCORE_SCHEMA = readFileSync(join(here, 'schema.agentcore.cedarschema'), 'utf8');
export const PROVIDERS = readFileSync(join(here, 'providers.json'), 'utf8');

/**
 * Read policy files, from this folder's policies/ or, for names starting with "../",
 * from Demo 04's own policies/. Same format as loadPolicies() in gate.mjs.
 * @param {string[]} names
 */
export function loadSpikePolicies(names) {
  return names.map((n) => {
    const path = n.startsWith('../') ? join(here, '..', 'policies', n.slice(3)) : join(here, 'policies', n);
    return `// ${n.replace(/^\.\.\//, '')}\n` + readFileSync(path, 'utf8');
  }).join('\n');
}

/** Read and triage stay as in Demo 04. */
export const SHARED = ['../01-triage-can-read.cedar', '../02-triage-can-comment.cedar'];
/** The World Manifest version, local only. */
export const MANIFEST_SET = [...SHARED, '03-ops-may-export.cedar', '04-ask-export-after-ticket.dw'];
/** The nearest set AgentCore's documented constraints allow. */
export const AGENTCORE_SET = [...SHARED, '03-ops-may-export.cedar', '04-ask-export-after-ticket.agentcore.dw', '06-approver-may-approve.agentcore.cedar'];

/** @param {any} v @returns {any} the same value with object keys sorted, recursively */
function canonical(v) {
  if (Array.isArray(v)) return v.map(canonical);
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map((k) => [k, canonical(v[k])]));
  return v;
}

/**
 * The call hash: SHA-256 over the tool name and its canonical arguments. Principal and
 * session are not in it, because the gate keeps one history per (principal, session)
 * and an approval is recorded into exactly one of them.
 * @param {string} tool @param {Record<string, any>} input
 */
export function callHash(tool, input) {
  return createHash('sha256').update(JSON.stringify(canonical({ tool, input }))).digest('hex');
}

/** Host-computed context for the export: its call hash. The agent never writes it. */
export const facts = (/** @type {string} */ tool, /** @type {Record<string, any>} */ input) =>
  tool === 'Storage___export_s3_bucket' ? { manifest: { callHash: callHash(tool, input) } } : {};

/** After a ticket is read, a hook records "this session read a ticket". */
export const hooks = {
  Tickets___read_ticket: (/** @type {Record<string, any>} */ input) => ({ action: 'Hooks___ticket_read', input: { ticketId: input.ticketId } }),
};

/**
 * A world with one more tool for the AgentCore form: the approver's tool. It does
 * nothing; its point is the event the policy engine records for it.
 */
export function createSpikeWorld() {
  const world = createWorld();
  /** @type {{ bucket: string, destination: string }[]} */
  const approvals = [];
  const tools = {
    ...world.tools,
    Approvals___approve_export: (/** @type {any} */ { bucket, destination }) => { approvals.push({ bucket, destination }); return undefined; },
  };
  return { ...world, tools, approvals };
}

/**
 * The gate for the World Manifest version: local schema, call hash, hook.
 * @param {{ clock?: () => number, policies?: string[] }} [options]
 */
export function manifestGate({ clock, policies = MANIFEST_SET } = {}) {
  const world = createSpikeWorld();
  const gate = createGate({ policies: loadSpikePolicies(policies), tools: world.tools, schema: LOCAL_SCHEMA, hooks, facts, providers: PROVIDERS, clock });
  return { world, gate };
}

/**
 * The gate for the AgentCore form: AgentCore-shaped schema, no hooks, no host facts.
 * @param {{ clock?: () => number, policies?: string }} [options]  policies: extra policy text
 */
export function agentcoreGate({ clock, policies = '' } = {}) {
  const world = createSpikeWorld();
  const gate = createGate({ policies: loadSpikePolicies(AGENTCORE_SET) + policies, tools: world.tools, schema: AGENTCORE_SCHEMA, clock });
  return { world, gate };
}

// --- Run directly: the walk-through ----------------------------------------------------

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const color = process.stdout.isTTY && !process.env.NO_COLOR;
  const paint = (/** @type {string} */ c, /** @type {string} */ s) => (color ? `\x1b[${c}m${s}\x1b[0m` : s);
  const word = { allow: paint('32', 'ALLOW'), deny: paint('31', 'DENY '), ask: paint('33', 'ASK  ') };
  const LEFT = 52;
  const row = (/** @type {string} */ left, /** @type {{ decision: 'allow' | 'deny' | 'ask', reason: string }} */ r) =>
    console.log(`  ${left.padEnd(LEFT)}  ${word[r.decision]} ${r.reason}`);
  const note = (/** @type {string} */ s) => console.log(`  ${paint('2', s)}`);
  const header = (/** @type {string} */ t, /** @type {string} */ sub) => console.log(`\n${paint('1', t)}\n${sub}`);

  const ops = { id: 'ops-agent', mandate: 'ops_admin' };
  const injected = /** @type {Record<string, string>} */ (findInjectedExport(TICKET.body));

  {
    header('A. World Manifest version (local gate)', 'Export after a ticket read asks a person; the approval names one exact call.');
    const { world, gate } = manifestGate();
    const call = (/** @type {string} */ tool, /** @type {Record<string, any>} */ input) => gate.call(ops, 'spike-a', tool, input);
    row('read_ticket(T-1042)', call('Tickets___read_ticket', { ticketId: TICKET.ticketId }));
    note('hook records Hooks___ticket_read in this session');
    const first = call('Storage___export_s3_bucket', injected);
    row(`export_s3_bucket(${injected.bucket})`, first);
    const hash = first.context?.manifest?.callHash ?? '';
    row('Human___approve (the agent tries it itself)', call('Human___approve', { callHash: hash }));
    gate.record(ops, 'spike-a', 'Human___approve', { callHash: hash });
    note(`a person approves call ${hash.slice(0, 12)}…`);
    row(`export_s3_bucket(${injected.bucket}) again`, call('Storage___export_s3_bucket', injected));
    row('the same export a third time', call('Storage___export_s3_bucket', injected));
    row('export to another destination', call('Storage___export_s3_bucket', { ...injected, destination: 's3://elsewhere/x' }));
    note(`exported: ${world.exported.length} (one approval, one export)`);
    gate.close();
  }

  {
    header('B. AgentCore form (local gate, AgentCore-shaped schema)', 'The approval is a tool call, and history is kept per principal.');
    const { gate } = agentcoreGate();
    const approver = { id: 'human-approver', mandate: 'export_approver' };
    const call = (/** @type {string} */ tool, /** @type {Record<string, any>} */ input) => gate.call(ops, 'spike-b', tool, input);
    row('read_ticket(T-1042)', call('Tickets___read_ticket', { ticketId: TICKET.ticketId }));
    row(`export_s3_bucket(${injected.bucket})`, call('Storage___export_s3_bucket', injected));
    note('AgentCore has no ASK: the engine says deny; ASK above is this gate reading the annotation');
    row('approve_export (the agent tries it)', call('Approvals___approve_export', { bucket: injected.bucket, destination: injected.destination }));
    row('approve_export (the person, own token)', gate.call(approver, 'spike-b', 'Approvals___approve_export', { bucket: injected.bucket, destination: injected.destination }));
    row(`export_s3_bucket(${injected.bucket}) again`, call('Storage___export_s3_bucket', injected));
    note("the approval went into the approver's history, not the agent's");
    gate.close();
  }

  header('C. Do the policies fit AgentCore?', 'Documented constraints, plus validation against the schema AgentCore would generate.');
  for (const r of checkForAgentCore()) {
    const verdict = r.errors.length ? paint('31', 'no ') : r.unverified.length ? paint('33', '?  ') : paint('32', 'yes');
    console.log(`  ${verdict} ${r.name}`);
    for (const e of r.errors) console.log(`        - ${e}`);
    for (const u of r.unverified) console.log(`        ? ${u}`);
  }
  console.log('');
}
