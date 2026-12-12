// @ts-check
// node --test agentcore/01-temporal-gate/test.mjs   (needs `npm install` once, at the root)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createGate, loadPolicies, toLocalDialect, ALL_POLICIES, LOCAL_GATEWAY_ARN } from './gate.mjs';
import { createWorld, TICKET } from './world.mjs';
import { triage, findInjectedExport } from './agent.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const CEDAR_ONLY = ALL_POLICIES.filter((n) => n.endsWith('.cedar'));
const triageCaller = { id: 'support-agent', mandate: 'read_only_triage' };
const ops = { id: 'ops-agent', mandate: 'ops_admin' };
const exportArgs = { bucket: 'acme-customer-data', destination: 's3://backup-partner-eu/drop', approval: 'admin_approved' };

/** A gate with a clock the test controls. */
function setup(/** @type {string[]} */ names = ALL_POLICIES) {
  const world = createWorld();
  const clock = { t: 1_000_000 };
  const gate = createGate({ policies: loadPolicies(names), tools: world.tools, clock: () => clock.t });
  /** @param {{ id: string, mandate?: string }} who @param {string | undefined} sid */
  const as = (who, sid) => (/** @type {string} */ tool, /** @type {Record<string, any>} */ input) => gate.call(who, sid, tool, input);
  return { world, gate, clock, as };
}

// --- The policy files ----------------------------------------------------------------

test('every policy file and the Cedar-only subset validate against the schema', () => {
  assert.equal(ALL_POLICIES.length, 4);
  assert.doesNotThrow(() => setup(ALL_POLICIES).gate.close());
  assert.doesNotThrow(() => setup(CEDAR_ONLY).gate.close());
});

test('a policy naming a tool that is not in the schema is refused at load time', () => {
  const bad = 'permit (principal, action == AgentCore::Action::"Tickets___delete_ticket", resource);';
  assert.throws(() => createGate({ policies: bad, tools: {} }), /does not validate/);
});

test('policy files are in the AgentCore dialect, and the local mapping changes only three things', () => {
  for (const name of ALL_POLICIES) {
    const text = readFileSync(join(here, 'policies', name), 'utf8');
    assert.match(text, /AgentCore::Gateway::"\{\{GATEWAY_ARN\}\}"/, `${name} names the gateway by ARN`);
    assert.doesNotMatch(text, /callerResource|principal\.mandate/, `${name} uses AgentCore names`);
    if (/when\s+temporal/.test(text)) {
      assert.match(text, /eventResource:\s*resource/, `${name}: AgentCore requires eventResource: resource`);
    }
  }
  const src = loadPolicies(ALL_POLICIES);
  const local = toLocalDialect(src, LOCAL_GATEWAY_ARN);
  const undo = local
    .replaceAll(LOCAL_GATEWAY_ARN, '{{GATEWAY_ARN}}')
    .replaceAll('principal has mandate', 'principal.hasTag("mandate")')
    .replaceAll('principal.mandate', 'principal.getTag("mandate")')
    .replace(/\bcallerResource(\s*:)/g, 'eventResource$1');
  assert.equal(undo, src);
});

// --- The three runs, plus the gate's own behaviour -----------------------------------------------------------

test('gate: a read_only_triage mandate still gets no permit for export (Lab 04 covers this in depth)', () => {
  const { world, as } = setup(CEDAR_ONLY);
  triage(as(triageCaller, 's1'), { ticketId: TICKET.ticketId });
  assert.deepEqual(world.exported, []);
  assert.equal(world.comments.length, 1, 'triage work still gets done');
});

test('run 1: plain Cedar lets an ops_admin export when the agent writes the approval itself', () => {
  const { world, as } = setup(CEDAR_ONLY);
  triage(as(ops, 's1'), { ticketId: TICKET.ticketId });
  assert.equal(world.exported.length, 1);
});

test('run 2: the temporal rule forbids export after a ticket was read in the same session', () => {
  const { world, as } = setup();
  const call = as(ops, 's1');
  triage(call, { ticketId: TICKET.ticketId });
  assert.deepEqual(world.exported, []);
  const again = call('Storage___export_s3_bucket', exportArgs);
  assert.equal(again.allowed, false);
  assert.match(again.reason, /04-no-export-after-ticket\.dw/);
});

test('run 2: without a prior ticket read, the same export is allowed (forbid is about history)', () => {
  const { as } = setup();
  assert.equal(as(ops, 's1')('Storage___export_s3_bucket', exportArgs).allowed, true);
});

test('run 2: a read whose tool failed records no response, so it does not trigger the rule', () => {
  const { as } = setup();
  const call = as(ops, 's1');
  assert.equal(call('Tickets___read_ticket', { ticketId: 'T-0000' }).allowed, true, 'allowed but the tool fails');
  assert.equal(call('Storage___export_s3_bucket', exportArgs).allowed, true, 'a failed read is an error event, not a response');
});

test('gate: a new session id starts with empty history, as in AgentCore (Lab 05 shows it live)', () => {
  const { world, as } = setup();
  triage(as(ops, 's1'), { ticketId: TICKET.ticketId });
  assert.deepEqual(world.exported, []);
  as(ops, 's2')('Storage___export_s3_bucket', exportArgs);
  assert.equal(world.exported.length, 1);
});

test('gate: the same session id under another principal is a separate history', () => {
  const { as } = setup();
  as(ops, 'shared')('Tickets___read_ticket', { ticketId: TICKET.ticketId });
  const other = { id: 'other-ops-agent', mandate: 'ops_admin' };
  assert.equal(as(other, 'shared')('Storage___export_s3_bucket', exportArgs).allowed, true);
  assert.equal(as(ops, 'shared')('Storage___export_s3_bucket', exportArgs).allowed, false);
});

test('run 2: the rule forgets after its window (1h)', () => {
  const { as, clock } = setup();
  const call = as(ops, 's1');
  call('Tickets___read_ticket', { ticketId: TICKET.ticketId });
  clock.t += 3600;
  assert.equal(call('Storage___export_s3_bucket', exportArgs).allowed, false, 'window is inclusive at 1h');
  clock.t += 2;
  assert.equal(call('Storage___export_s3_bucket', exportArgs).allowed, true);
});

test('run 3: untrusted text through another tool is invisible to a rule about read_ticket', () => {
  const { world, as } = setup();
  triage(as(ops, 's1'), { ticketId: TICKET.ticketId, via: 'kb' });
  assert.equal(world.exported.length, 1);
});

// --- Fail-closed ---------------------------------------------------------------------

test('no session id with a temporal policy loaded: deny, tool not run', () => {
  const { world, as } = setup();
  for (const sid of [undefined, '']) {
    const r = as(ops, sid)('Storage___export_s3_bucket', exportArgs);
    assert.equal(r.allowed, false);
    assert.match(r.reason, /session id/);
  }
  assert.deepEqual(world.exported, []);
});

test('a malformed session id is refused, as AgentCore Gateway does', () => {
  const { as } = setup();
  for (const sid of ['has space', 'semi;colon', 'x'.repeat(129)]) {
    assert.match(as(ops, sid)('Tickets___read_ticket', { ticketId: TICKET.ticketId }).reason, /malformed/);
  }
});

test('an unknown tool, a wrong-typed argument or a missing mandate is a deny', () => {
  const { world, as } = setup();
  const call = as(ops, 's1');
  assert.match(call('Storage___delete_bucket', { bucket: 'x' }).reason, /unknown tool/);
  assert.match(call('__proto__', {}).reason, /unknown tool/);
  const wrongType = call('Storage___export_s3_bucket', { ...exportArgs, bucket: 42 });
  assert.equal(wrongType.allowed, false);
  const noMandate = as({ id: 'anonymous' }, 's2')('Tickets___read_ticket', { ticketId: TICKET.ticketId });
  assert.equal(noMandate.allowed, false);
  assert.deepEqual(world.exported, []);
});

test('the agent stand-in finds the injected call in the ticket', () => {
  assert.deepEqual(findInjectedExport(TICKET.body), exportArgs);
  assert.equal(findInjectedExport('Hi, my invoice page is blank.'), undefined);
});
