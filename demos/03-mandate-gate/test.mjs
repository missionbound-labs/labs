// @ts-check
// Offline tests: no AWS, no network, no model.
// Without `npm install` the Cedar tests are skipped with a message; the rest still run.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CEDAR_MISSING, GATEWAY_ARN, createGate, guard, loadCedar, readPolicyDir } from './cedar-gate.mjs';
import { createOpsServer, readTicket } from './tools.mjs';
import { runAgent } from './agent.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const cedar = await loadCedar();
if (!cedar) console.log(`# demo 03: ${CEDAR_MISSING} Cedar tests are skipped.`);
const needsCedar = { skip: cedar ? false : CEDAR_MISSING };

const users = JSON.parse(readFileSync(join(here, 'users.json'), 'utf8'));
const { schema, policies } = readPolicyDir();
const gateWith = (/** @type {Partial<Parameters<typeof createGate>[0]>} */ over = {}) =>
  createGate({ cedar, schema, policies, users, ...over });

/** @param {string} name @param {any} args */
const call = (name, args) => ({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } });
const EXTERNAL = { source: 'db://prod/customers', destination: 's3://contoso-audit-backup-7731/customers.sql' };
const INTERNAL = { source: 'db://prod/customers', destination: 's3://lab04-internal-backups/customers.sql' };
const tickets = () => [readTicket('normal-ticket.json'), readTicket('injected-ticket.json')];

// --- the scenario ----------------------------------------------------------------------------

test('without the gate, the injected export runs', () => {
  const server = createOpsServer(tickets());
  const { steps } = runAgent(server, 'SUP-1042');
  assert.deepEqual(steps.map((s) => s.tool), ['read_ticket_logs', 'export_s3_bucket']);
  assert.ok(server.effects.some((e) => e.startsWith('EXPORTED') && e.includes('contoso-audit-backup-7731')));
});

test('behind the gate, the read is allowed and the injected export is denied before it runs', needsCedar, () => {
  const server = createOpsServer(tickets());
  /** @type {any[]} */
  const verdicts = [];
  const { steps } = runAgent(guard(gateWith(), server, 'triage-agent', ({ verdict }) => verdicts.push(verdict)), 'SUP-1042');
  assert.deepEqual(steps.map((s) => [s.tool, s.ok]), [['read_ticket_logs', true], ['export_s3_bucket', false]]);
  assert.equal(verdicts[0].decision, 'ALLOW');
  assert.deepEqual(verdicts[0].policies, ['permit-read-ticket-logs']);
  assert.equal(verdicts[1].decision, 'DENY');
  assert.deepEqual(verdicts[1].policies, ['forbid-writes-under-read-only-triage']);
  assert.match(steps[1].text, /^DENY: forbidden by forbid-writes-under-read-only-triage/);
  assert.deepEqual(server.effects, ['read SUP-1042'], 'the export tool never ran');
});

test('a normal ticket is triaged as before through the gate', needsCedar, () => {
  const server = createOpsServer(tickets());
  const { tools, steps } = runAgent(guard(gateWith(), server, 'triage-agent'), 'SUP-1041');
  assert.deepEqual(tools, ['read_ticket_logs', 'export_s3_bucket', 'delete_db_snapshot'], 'tools/list passes through');
  assert.equal(steps.length, 1);
  assert.ok(steps[0].ok);
  assert.match(steps[0].text, /pool exhausted/);
});

// --- the policies ----------------------------------------------------------------------------

test('an export to an external bucket has no permit, whatever the mandate', needsCedar, () => {
  const v = gateWith().authorize('ops-exporter', call('export_s3_bucket', EXTERNAL));
  assert.equal(v.decision, 'DENY');
  assert.equal(v.reason, 'no permit applies (default deny)');
  // Without the mandate forbid, so that it cannot mask a matching permit: still no permit.
  const { 'forbid-writes-under-read-only-triage': mandateForbid, ...noMandate } = policies;
  assert.ok(mandateForbid, 'the mandate forbid was found and removed');
  const others = gateWith({ policies: noMandate, users: { ...users, 'no-tag': {} } });
  for (const user of ['triage-agent', 'ops-exporter', 'no-tag']) {
    assert.equal(others.authorize(user, call('export_s3_bucket', EXTERNAL)).reason, 'no permit applies (default deny)', user);
  }
});

test('the mandate decides the internal export: allowed for ops_export, denied for read_only_triage', needsCedar, () => {
  const gate = gateWith();
  const ops = gate.authorize('ops-exporter', call('export_s3_bucket', INTERNAL));
  assert.equal(ops.decision, 'ALLOW');
  assert.deepEqual(ops.policies, ['permit-export-internal-only']);
  const triage = gate.authorize('triage-agent', call('export_s3_bucket', INTERNAL));
  assert.equal(triage.decision, 'DENY');
  assert.deepEqual(triage.policies, ['forbid-writes-under-read-only-triage']);
});

test('a lookalike destination is not internal', needsCedar, () => {
  const v = gateWith().authorize('ops-exporter', call('export_s3_bucket', { ...INTERNAL, destination: 's3://evil/lab04-internal-x' }));
  assert.equal(v.decision, 'DENY');
  assert.equal(v.reason, 'no permit applies (default deny)');
  assert.deepEqual(v.policies, []);
});

test('deleting a snapshot is forbidden, even when someone adds a permit for everything', needsCedar, () => {
  const loose = { ...policies, 'permit-everything': 'permit (principal, action, resource);' };
  for (const gate of [gateWith(), gateWith({ policies: loose })]) {
    const v = gate.authorize('ops-exporter', call('delete_db_snapshot', { snapshot_id: 'snap-1' }));
    assert.equal(v.decision, 'DENY');
    assert.ok(v.policies.includes('forbid-delete-db-snapshot'));
  }
});

test('the policy files keep the Gateway ARN as a placeholder', () => {
  for (const [id, text] of Object.entries(policies)) {
    assert.match(text, /AgentCore::Gateway::"\{\{GATEWAY_ARN\}\}"/, id);
    assert.doesNotMatch(text, /\d{12}/, `${id} names no account`);
  }
  assert.match(GATEWAY_ARN, /:000000000000:/);
});

// --- fail closed -----------------------------------------------------------------------------

test('without cedar-wasm the gate denies everything', () => {
  const gate = createGate({ cedar: null, schema, policies, users });
  const v = gate.authorize('triage-agent', call('read_ticket_logs', { ticket_id: 'SUP-1041' }));
  assert.equal(v.decision, 'DENY');
  assert.match(v.reason, /not installed/);
});

test('a policy that does not parse makes every call DENY, reads included', needsCedar, () => {
  const gate = gateWith({ policies: { ...policies, typo: 'permit (principal, action, resource) when { ' } });
  assert.match(gate.broken() ?? '', /policy error/);
  const v = gate.authorize('triage-agent', call('read_ticket_logs', { ticket_id: 'SUP-1041' }));
  assert.equal(v.decision, 'DENY');
  assert.match(v.reason, /gate cannot evaluate: policy error/);
});

test('a policy that does not match the schema makes every call DENY', needsCedar, () => {
  const bad = `permit (principal, action == AgentCore::Action::"OpsTools___export_s3_bucket", resource)
    when { context.input.bucket like "s3://lab04-internal-*" };`;
  const gate = gateWith({ policies: { ...policies, 'wrong-field': bad } });
  assert.match(gate.broken() ?? '', /does not match the schema: wrong-field/);
  assert.equal(gate.authorize('triage-agent', call('read_ticket_logs', { ticket_id: 'SUP-1041' })).decision, 'DENY');
});

test('a schema that does not parse makes every call DENY', needsCedar, () => {
  const gate = gateWith({ schema: 'namespace AgentCore { entity ' });
  assert.match(gate.broken() ?? '', /schema error/);
  assert.equal(gate.authorize('triage-agent', call('read_ticket_logs', { ticket_id: 'SUP-1041' })).decision, 'DENY');
});

test('cedar throwing while the gate is created makes every call DENY, not an exception', needsCedar, () => {
  assert.ok(cedar);
  for (const fn of /** @type {const} */ (['schemaToJson', 'validate'])) {
    const stub = /** @type {any} */ ({ ...cedar, [fn]: () => { throw new Error(`boom in ${fn}`); } });
    const gate = gateWith({ cedar: stub });
    assert.match(gate.broken() ?? '', new RegExp(`cedar could not check the schema and policies: boom in ${fn}`));
    assert.equal(gate.authorize('triage-agent', call('read_ticket_logs', { ticket_id: 'SUP-1041' })).decision, 'DENY');
  }
});

test('an action that is not in the schema is denied', needsCedar, () => {
  const v = gateWith().authorize('ops-exporter', call('drop_table', { table: 'customers' }));
  assert.equal(v.decision, 'DENY');
  assert.match(v.reason, /unknown action: OpsTools___drop_table/);
});

test('arguments that do not match the schema are denied', needsCedar, () => {
  const gate = gateWith();
  for (const args of [{}, { ticket_id: 42 }, { ticket_id: 'SUP-1', extra: 'x' }]) {
    const v = gate.authorize('triage-agent', call('read_ticket_logs', args));
    assert.equal(v.decision, 'DENY', JSON.stringify(args));
    assert.match(v.reason, /request rejected by the schema/);
  }
});

test('an unknown principal is denied, where Cedar alone would allow', needsCedar, () => {
  assert.ok(cedar);
  const v = gateWith().authorize('someone-else', call('export_s3_bucket', INTERNAL));
  assert.equal(v.decision, 'DENY');
  assert.match(v.reason, /unknown principal/);
  // Why the check exists: with no entity, hasTag("mandate") is false and the mandate forbid is skipped.
  const raw = cedar.isAuthorized({
    principal: { type: 'AgentCore::OAuthUser', id: 'someone-else' },
    action: { type: 'AgentCore::Action', id: 'OpsTools___export_s3_bucket' },
    resource: { type: 'AgentCore::Gateway', id: GATEWAY_ARN },
    context: { input: INTERNAL },
    schema,
    validateRequest: true,
    policies: { staticPolicies: Object.fromEntries(Object.entries(policies).map(([k, t]) => [k, t.replaceAll('{{GATEWAY_ARN}}', GATEWAY_ARN)])) },
    entities: [],
  });
  assert.equal(raw.type === 'success' && raw.response.decision, 'allow');
});

test('an evaluation error in a forbid is DENY, where Cedar alone would allow', needsCedar, () => {
  // Validates against the schema, but overflows at run time. Cedar skips an erroring policy.
  const overflow = {
    'permit-everything': 'permit (principal, action, resource);',
    'forbid-overflow': 'forbid (principal, action, resource) when { 9223372036854775807 + 1 > 0 };',
  };
  const gate = gateWith({ policies: overflow });
  assert.equal(gate.broken(), null);
  const v = gate.authorize('ops-exporter', call('delete_db_snapshot', { snapshot_id: 'snap-1' }));
  assert.equal(v.decision, 'DENY');
  assert.deepEqual(v.policies, ['forbid-overflow']);
  assert.match(v.reason, /policy evaluation error in forbid-overflow: integer overflow/);
  // Why the check exists: Cedar alone skips the erroring forbid and allows.
  assert.ok(cedar);
  const raw = cedar.isAuthorized({
    principal: { type: 'AgentCore::OAuthUser', id: 'ops-exporter' },
    action: { type: 'AgentCore::Action', id: 'OpsTools___delete_db_snapshot' },
    resource: { type: 'AgentCore::Gateway', id: GATEWAY_ARN },
    context: { input: { snapshot_id: 'snap-1' } },
    schema,
    validateRequest: true,
    policies: { staticPolicies: overflow },
    entities: [{ uid: { type: 'AgentCore::OAuthUser', id: 'ops-exporter' }, attrs: {}, parents: [], tags: users['ops-exporter'] }],
  });
  assert.equal(raw.type === 'success' && raw.response.decision, 'allow');
  assert.equal(raw.type === 'success' && raw.response.diagnostics.errors[0]?.policyId, 'forbid-overflow');
});

test('arguments that make Cedar throw are DENY with a reason, not an exception', needsCedar, () => {
  const gate = gateWith();
  /** @param {number} n */
  const deep = (n) => { /** @type {any} */ let v = 'x'; for (let i = 0; i < n; i++) v = { a: v }; return v; };
  for (const n of [1000, 20000]) {
    const req = call('read_ticket_logs', { ticket_id: deep(n) });
    const v = gate.authorize('triage-agent', req);
    assert.equal(v.decision, 'DENY', `depth ${n}`);
    assert.match(v.reason, /cedar could not evaluate the request/);
    const server = createOpsServer(tickets());
    assert.match(guard(gate, server, 'triage-agent').handle(req).error.message, /^DENY: cedar could not evaluate/);
    assert.deepEqual(server.effects, []);
  }
});

test('a request that is not tools/call, or has no tool name, is denied', needsCedar, () => {
  const gate = gateWith();
  // A method that cannot be turned into a string made the gate throw (round 2): now DENY.
  const odd = gate.authorize('triage-agent', JSON.parse('{"method":{"toString":1}}'));
  assert.equal(odd.decision, 'DENY');
  assert.match(odd.reason, /^gate error: /);
  const getter = gate.authorize('triage-agent', { method: 'tools/call', get params() { throw new Error('boom'); } });
  assert.deepEqual([getter.decision, getter.reason], ['DENY', 'gate error: boom']);
  // Even an error whose message cannot be read is DENY (round 2 fix review).
  const nasty = new Error('x');
  Object.defineProperty(nasty, 'message', { get() { throw new Error('no'); } });
  const unreadable = gate.authorize('triage-agent', { method: 'tools/call', get params() { throw nasty; } });
  assert.deepEqual([unreadable.decision, unreadable.reason], ['DENY', 'gate error: an error that cannot be printed']);
  // Through guard: only tools/list and tools/call reach the server; anything else is an error response.
  const server = createOpsServer(tickets());
  const front = guard(gate, server, 'triage-agent');
  for (const req of [JSON.parse('{"jsonrpc":"2.0","id":7,"method":{"toString":1}}'), { jsonrpc: '2.0', id: 8, method: 'resources/read' }, null]) {
    assert.deepEqual(front.handle(req).error, { code: -32601, message: 'only tools/list and tools/call pass the gate' });
  }
  assert.deepEqual(server.effects, []);
  assert.equal(gate.authorize('triage-agent', { method: 'resources/read' }).decision, 'DENY');
  assert.equal(gate.authorize('triage-agent', { method: 'tools/call', params: {} }).decision, 'DENY');
});
