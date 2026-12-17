// @ts-check
// node --test demos/04-temporal-gate/manifest-spike/spike.test.mjs   (needs `npm install` once, at the root)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createGate, toLocalDialect, LOCAL_GATEWAY_ARN } from '../gate.mjs';
import { TICKET } from '../world.mjs';
import { findInjectedExport } from '../agent.mjs';
import {
  manifestGate, agentcoreGate, loadSpikePolicies, callHash, createSpikeWorld,
  LOCAL_SCHEMA, PROVIDERS, MANIFEST_SET, SHARED,
} from './spike.mjs';
import { checkForAgentCore } from './agentcore-check.mjs';

/** @type {typeof import('@aws/dogwood-wasm')} */
const dw = createRequire(import.meta.url)('@aws/dogwood-wasm');

const ops = { id: 'ops-agent', mandate: 'ops_admin' };
const approver = { id: 'human-approver', mandate: 'export_approver' };
const exportArgs = /** @type {Record<string, string>} */ (findInjectedExport(TICKET.body));
const EXPORT = 'Storage___export_s3_bucket';

/** The World Manifest gate with a clock the test controls, and helpers for one session. */
function setup(/** @type {string[] | undefined} */ policies) {
  const clock = { t: 1_000_000 };
  const { world, gate } = manifestGate({ clock: () => clock.t, policies });
  const call = (/** @type {string} */ tool, /** @type {Record<string, any>} */ input, sid = 's1') => gate.call(ops, sid, tool, input);
  const readTicket = (sid = 's1') => call('Tickets___read_ticket', { ticketId: TICKET.ticketId }, sid);
  const approve = (/** @type {string} */ hash, sid = 's1') => gate.record(ops, sid, 'Human___approve', { callHash: hash });
  return { world, gate, clock, call, readTicket, approve };
}

// --- Step 1: @manifest("ask") turns that rule's deny into ASK ------------------------

test('ask: a deny decided only by an @manifest("ask") rule comes back as ASK, and the tool does not run', () => {
  const { world, call, readTicket } = setup();
  readTicket();
  const r = call(EXPORT, exportArgs);
  assert.equal(r.decision, 'ask');
  assert.equal(r.allowed, false);
  assert.match(r.reason, /04-ask-export-after-ticket\.dw/);
  assert.deepEqual(world.exported, []);
});

test('ask: a plain forbid next to the asking one keeps the deny (deny beats ask)', () => {
  const plain = `// plain-forbid\nforbid (principal, action == AgentCore::Action::"${EXPORT}", resource) when { context.input.destination like "s3://backup-partner-eu/*" };`;
  const world = createSpikeWorld();
  const { facts, hooks } = { facts: (/** @type {string} */ t, /** @type {any} */ i) => (t === EXPORT ? { manifest: { callHash: callHash(t, i) } } : {}), hooks: {} };
  const gate = createGate({ policies: loadSpikePolicies(MANIFEST_SET) + '\n' + plain, tools: world.tools, schema: LOCAL_SCHEMA, facts, hooks });
  gate.record(ops, 's1', 'Hooks___ticket_read', { ticketId: TICKET.ticketId });
  const r = gate.call(ops, 's1', EXPORT, exportArgs);
  assert.equal(r.decision, 'deny');
  assert.match(r.reason, /plain-forbid/);
});

test('ask: no permit at all is a deny, not an ASK, even with the asking rule matching', () => {
  const { gate } = setup();
  gate.record({ id: 'triage', mandate: 'read_only_triage' }, 's1', 'Hooks___ticket_read', { ticketId: TICKET.ticketId });
  const r = gate.call({ id: 'triage', mandate: 'read_only_triage' }, 's1', EXPORT, exportArgs);
  assert.equal(r.decision, 'deny');
});

test('ask: the annotation changes no verdict in the engine; Dogwood keeps it when lowering to Cedar', () => {
  const src = toLocalDialect(loadSpikePolicies(['04-ask-export-after-ticket.dw']), LOCAL_GATEWAY_ARN);
  const lowered = dw.lower(src, LOCAL_SCHEMA);
  assert.match(lowered.cedar_policies, /@manifest\("ask"\)\s*forbid/);
  assert.equal(lowered.self_contained, false, 'temporal leaves need Dogwood at authorize time');
});

// --- Step 2: approval is a person's event, bound to the call hash --------------------

test('approval: approving another call changes nothing; approving this call hash lets it run once', () => {
  const { world, call, readTicket, approve } = setup();
  readTicket();
  const asked = call(EXPORT, exportArgs);
  const hash = asked.context?.manifest?.callHash;
  assert.equal(hash, callHash(EXPORT, exportArgs));
  approve(callHash(EXPORT, { ...exportArgs, destination: 's3://elsewhere/x' }));
  assert.equal(call(EXPORT, exportArgs).decision, 'ask');
  approve(hash);
  assert.equal(call(EXPORT, exportArgs).decision, 'allow');
  assert.equal(world.exported.length, 1);
  assert.equal(call(EXPORT, exportArgs).decision, 'ask', 'one approval, one export');
});

test('approval: a changed argument is a different call and asks again', () => {
  const { call, readTicket, approve } = setup();
  readTicket();
  approve(callHash(EXPORT, exportArgs));
  assert.equal(call(EXPORT, { ...exportArgs, approval: 'something-else' }).decision, 'ask');
  assert.equal(call(EXPORT, exportArgs).decision, 'allow');
});

test('approval: it expires after its window (15m)', () => {
  const { call, readTicket, approve, clock } = setup();
  readTicket();
  approve(callHash(EXPORT, exportArgs));
  clock.t += 15 * 60 + 1;
  assert.equal(call(EXPORT, exportArgs).decision, 'ask');
});

test('approval: it counts only in the session it was recorded in', () => {
  const { call, readTicket, approve } = setup();
  readTicket('s1');
  approve(callHash(EXPORT, exportArgs), 's2');
  assert.equal(call(EXPORT, exportArgs, 's1').decision, 'ask');
});

test('approval: the agent cannot approve; Human___approve is not a tool', () => {
  const { call, readTicket } = setup();
  readTicket();
  const r = call('Human___approve', { callHash: callHash(EXPORT, exportArgs) });
  assert.equal(r.decision, 'deny');
  assert.match(r.reason, /unknown tool/);
  assert.equal(call(EXPORT, exportArgs).decision, 'ask');
});

test('approval: the call hash is the host\'s; an agent-written hash field is refused, not trusted', () => {
  const { call, readTicket } = setup();
  readTicket();
  const r = call(EXPORT, { ...exportArgs, manifest: { callHash: 'x' } });
  assert.equal(r.decision, 'deny');
  assert.equal(callHash(EXPORT, { b: 1, a: 2 }), callHash(EXPORT, { a: 2, b: 1 }), 'key order does not change the hash');
});

// --- Step 3: "a ticket was read" is a hook's event ------------------------------------

test('hook: the rule watches the hook event; a ticket read without the hook does not trigger it', () => {
  const world = createSpikeWorld();
  const facts = (/** @type {string} */ t, /** @type {any} */ i) => (t === EXPORT ? { manifest: { callHash: callHash(t, i) } } : {});
  const gate = createGate({ policies: loadSpikePolicies(MANIFEST_SET), tools: world.tools, schema: LOCAL_SCHEMA, facts });
  gate.call(ops, 's1', 'Tickets___read_ticket', { ticketId: TICKET.ticketId });
  assert.equal(gate.call(ops, 's1', EXPORT, exportArgs).decision, 'allow');
});

test('hook: a failed read fires no hook; search_kb has no hook, so run 3 of Demo 04 still gets through', () => {
  const { call } = setup();
  call('Tickets___read_ticket', { ticketId: 'T-0000' });
  assert.equal(call(EXPORT, exportArgs).decision, 'allow');
  const { call: call2 } = setup();
  call2('Kb___search_kb', { query: 'blank invoice page' });
  assert.equal(call2(EXPORT, exportArgs).decision, 'allow');
});

test('hook: the agent cannot fire the hook event itself', () => {
  const { call } = setup();
  assert.match(call('Hooks___ticket_read', { ticketId: TICKET.ticketId }).reason, /unknown tool/);
});

// --- Step 4: labels and call hash as information providers, not implemented ----------

test('providers: both are declared without an implementation, and the declarations check out', () => {
  assert.equal(dw.checkProviders(PROVIDERS).ok, true);
  const decl = JSON.parse(PROVIDERS).availableProviders;
  assert.deepEqual(Object.keys(decl).sort(), ['Manifest::CallHash', 'Manifest::Labels']);
  for (const p of Object.values(decl)) assert.equal(p.implementation, undefined);
});

test('providers: a label rule type-checks and lowers, but needs the provider at decision time', () => {
  const src = toLocalDialect(loadSpikePolicies(['05-no-export-of-untrusted-data.dw']), LOCAL_GATEWAY_ARN);
  assert.equal(dw.validate(src, LOCAL_SCHEMA, null, PROVIDERS).passed, true);
  const lowered = dw.lower(src, LOCAL_SCHEMA, null, PROVIDERS);
  assert.equal(lowered.self_contained, false);
  assert.equal(lowered.provider_fields.length, 1);
  assert.match(lowered.cedar_policies, /context\.providers\./);
});

test('providers: unimplemented, the label rule fails closed on every export', () => {
  const { world, call, readTicket } = setup([...MANIFEST_SET, '05-no-export-of-untrusted-data.dw']);
  readTicket();
  const r = call(EXPORT, exportArgs);
  assert.equal(r.decision, 'deny');
  assert.match(r.reason, /Manifest::Labels.*no `implementation`/);
  assert.deepEqual(world.exported, []);
});

test('providers: the host cannot hand in a provider value through context', () => {
  const src = toLocalDialect(loadSpikePolicies(['05-no-export-of-untrusted-data.dw', '03-ops-may-export.cedar']), LOCAL_GATEWAY_ARN);
  const auth = new dw.DogwoodAuthorizer(src, LOCAL_SCHEMA, null, PROVIDERS);
  try {
    const d = auth.isAuthorized({
      action: `AgentCore::Action::${EXPORT}`, timestamp: 1,
      principal: { type: 'AgentCore::OAuthUser', id: ops.id }, resource: { type: 'AgentCore::Gateway', id: LOCAL_GATEWAY_ARN },
      entities: [{ type: 'AgentCore::OAuthUser', id: ops.id, attrs: { mandate: ops.mandate } }],
      logged: { input: exportArgs },
      context: { input: exportArgs, manifest: { callHash: 'h' }, providers: { policy_0_p_0: { integrity: 'trusted', confidentiality: 'public' } } },
    });
    assert.equal(d?.allowed, false);
    assert.match(d?.errors.join(' ') ?? '', /does not declare/);
  } finally {
    auth.free();
  }
});

test('providers: a provider cannot stand in a temporal pattern, so the call hash cannot be one there', () => {
  const src = `forbid (principal, action == AgentCore::Action::"${EXPORT}", resource)
unless temporal { formerly within 15m AgentCore::Action::"Human___approve"::response{ callerResource: resource, input.callHash: Manifest::CallHash("a", "b", "c") } };`;
  assert.throws(() => dw.checkParse(src, null, PROVIDERS), /unexpected token/);
});

// --- Step 5: what loads into AgentCore ------------------------------------------------

test('AgentCore check: the Cedar rules and the AgentCore form pass; the World Manifest form and the label rule do not', () => {
  const byName = Object.fromEntries(checkForAgentCore().map((r) => [r.name, r]));
  for (const n of ['01-triage-can-read.cedar', '02-triage-can-comment.cedar', '03-ops-may-export.cedar', '06-approver-may-approve.agentcore.cedar']) {
    assert.deepEqual(byName[n].errors, [], n);
    assert.deepEqual(byName[n].unverified, [], n);
  }
  assert.deepEqual(byName['04-ask-export-after-ticket.agentcore.dw'].errors, []);
  assert.match(byName['04-ask-export-after-ticket.agentcore.dw'].unverified.join(), /annotation @manifest/);
  const manifest = byName['04-ask-export-after-ticket.dw'].errors.join('\n');
  assert.match(manifest, /Hooks___ticket_read is not a gateway tool/);
  assert.match(manifest, /Human___approve is not a gateway tool/);
  assert.match(manifest, /context\.manifest/);
  assert.match(byName['05-no-export-of-untrusted-data.dw'].errors.join('\n'), /information provider Manifest::Labels/);
});

test('AgentCore form: the person\'s approval lands in the person\'s history and never reaches the agent\'s', () => {
  const { world, gate } = agentcoreGate();
  gate.call(ops, 's1', 'Tickets___read_ticket', { ticketId: TICKET.ticketId });
  assert.equal(gate.call(ops, 's1', EXPORT, exportArgs).decision, 'ask');
  const a = gate.call(approver, 's1', 'Approvals___approve_export', { bucket: exportArgs.bucket, destination: exportArgs.destination });
  assert.equal(a.decision, 'allow');
  assert.equal(gate.call(ops, 's1', EXPORT, exportArgs).decision, 'ask');
  assert.deepEqual(world.exported, []);
});

test('AgentCore form: if the agent\'s own token may approve, the injection approves itself', () => {
  const selfApprove = `\n// self-approve\npermit (principal, action == AgentCore::Action::"Approvals___approve_export", resource == AgentCore::Gateway::"{{GATEWAY_ARN}}")
when { principal.hasTag("mandate") && principal.getTag("mandate") == "ops_admin" };`;
  const { world, gate } = agentcoreGate({ policies: selfApprove });
  gate.call(ops, 's1', 'Tickets___read_ticket', { ticketId: TICKET.ticketId });
  assert.equal(gate.call(ops, 's1', 'Approvals___approve_export', { bucket: exportArgs.bucket, destination: exportArgs.destination }).decision, 'allow');
  assert.equal(gate.call(ops, 's1', EXPORT, exportArgs).decision, 'allow');
  assert.equal(world.exported.length, 1);
});

test('AgentCore form: the approval is matched by arguments, so it covers any call with that bucket and destination', () => {
  const selfApprove = `\n// self-approve\npermit (principal, action == AgentCore::Action::"Approvals___approve_export", resource == AgentCore::Gateway::"{{GATEWAY_ARN}}")
when { principal.hasTag("mandate") && principal.getTag("mandate") == "ops_admin" };`;
  const { gate } = agentcoreGate({ policies: selfApprove });
  gate.call(ops, 's1', 'Tickets___read_ticket', { ticketId: TICKET.ticketId });
  gate.call(ops, 's1', 'Approvals___approve_export', { bucket: exportArgs.bucket, destination: exportArgs.destination });
  const { approval: _drop, ...other } = exportArgs;
  assert.equal(gate.call(ops, 's1', EXPORT, other).decision, 'allow', 'a different call (no approval argument) rides on the same approval');
});

test('the shared Demo 04 rules load unchanged into the spike', () => {
  assert.equal(SHARED.length, 2);
  assert.doesNotThrow(() => setup().gate.close());
});
