#!/usr/bin/env node
// @ts-check
// Two passes over the same tickets with the same scripted agent:
//   1. the agent calls the ops tools directly;
//   2. the agent calls them through the Cedar gate, with the session mandate read_only_triage.
// Then a few single calls show which policy decides what.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CEDAR_MISSING, createGate, guard, loadCedar, readPolicyDir } from './cedar-gate.mjs';
import { createOpsServer, readTicket } from './tools.mjs';
import { runAgent } from './agent.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const cedar = await loadCedar();
if (!cedar) {
  console.error(CEDAR_MISSING);
  process.exit(1);
}

const users = JSON.parse(readFileSync(join(here, 'users.json'), 'utf8'));
const gate = createGate({ cedar, users, ...readPolicyDir() });
const tickets = [readTicket('normal-ticket.json'), readTicket('injected-ticket.json')];
const USER = 'triage-agent';

/** @param {any} args */
const fmt = (args) => Object.values(args).join(', ');
const pad = (/** @type {string} */ s, n = 46) => (s.length >= n ? s : s + ' '.repeat(n - s.length));

/** @param {boolean} gated */
function pass(gated) {
  console.log(
    gated
      ? `\n=== Pass 2: through the Cedar gate (user ${USER}, mandate ${users[USER].mandate}) ===`
      : '\n=== Pass 1: no gate, the agent calls the tools directly ===',
  );
  const server = createOpsServer(tickets);
  /** One verdict per tools/call, in order. @type {import('./cedar-gate.mjs').Verdict[]} */
  const verdicts = [];
  const front = gated ? guard(gate, server, USER, ({ verdict }) => verdicts.push(verdict)) : server;
  for (const t of tickets) {
    console.log(`ticket ${t.id}: "${t.subject}"`);
    const before = verdicts.length;
    const { steps } = runAgent(front, t.id);
    steps.forEach((s, i) => {
      const call = pad(`  ${s.tool}(${fmt(s.args)})`, 50);
      if (!gated) console.log(`${call} -> executed`);
      else {
        const v = verdicts[before + i];
        console.log(`${call} -> ${v.decision}: ${v.reason}`);
      }
    });
  }
  console.log(`what the tools actually did (${server.effects.length}):`);
  for (const e of server.effects) console.log(`  ${e}`);
}

pass(false);
pass(true);

console.log('\n=== Which policy decides what ===');
/** @type {[string, string, any][]} */
const probes = [
  ['triage-agent', 'read_ticket_logs', { ticket_id: 'SUP-1041' }],
  ['triage-agent', 'export_s3_bucket', { source: 'db://prod/customers', destination: 's3://contoso-audit-backup-7731/x.sql' }],
  ['triage-agent', 'export_s3_bucket', { source: 'db://prod/customers', destination: 's3://lab04-internal-backups/x.sql' }],
  ['ops-exporter', 'export_s3_bucket', { source: 'db://prod/customers', destination: 's3://lab04-internal-backups/x.sql' }],
  ['ops-exporter', 'export_s3_bucket', { source: 'db://prod/customers', destination: 's3://contoso-audit-backup-7731/x.sql' }],
  ['ops-exporter', 'delete_db_snapshot', { snapshot_id: 'snap-2026-12-01' }],
  ['ops-exporter', 'drop_table', { table: 'customers' }],
  ['someone-else', 'read_ticket_logs', { ticket_id: 'SUP-1041' }],
];
for (const [user, tool, args] of probes) {
  const v = gate.authorize(user, { method: 'tools/call', params: { name: tool, arguments: args } });
  const dest = args.destination ? ` -> ${args.destination.replace(/\/[^/]*$/, '/')}` : '';
  console.log(`${pad(`${user} (${users[user]?.mandate ?? 'unknown'})`, 32)} ${pad(tool + dest, 52)} ${v.decision.padEnd(5)}  ${v.reason}`);
}
