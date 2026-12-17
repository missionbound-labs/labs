// @ts-check
// The mandate gate: every tool call passes through one function that asks a Dogwood
// authorizer, and runs the tool only on an explicit allow. Anything else is a deny.
//
// It mirrors how AgentCore Gateway with a Policy Engine in ENFORCE mode treats a call:
//   - the caller's identity (principal) and its mandate come from the token, not the agent;
//   - each MCP tool is an action "<Target>___<tool>", its arguments are context.input;
//   - temporal history is kept per (principal, policy session id), and the session id
//     is whatever the client sends in x-amzn-bedrock-agentcore-policy-session-id;
//   - a request without a session id fails when the engine holds a temporal policy.
// No model sits on this path. The decision is the Dogwood/Cedar engine's, nothing else.

import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';

const here = dirname(fileURLToPath(import.meta.url));

/** @type {typeof import('@aws/dogwood-wasm')} */
let dw;
try {
  dw = createRequire(import.meta.url)('@aws/dogwood-wasm');
} catch {
  throw new Error(
    'This demo needs @aws/dogwood-wasm, the Dogwood policy engine. ' +
    'Run `npm install` once in the repository root (or in this folder), then try again.',
  );
}

/** A local stand-in for the gateway's ARN. Policies say {{GATEWAY_ARN}}; see README. */
export const LOCAL_GATEWAY_ARN = 'arn:aws:bedrock-agentcore:us-east-1:000000000000:gateway/local-temporal-gate';

/** Same rule AgentCore Gateway applies to the policy session header. */
const SESSION_ID = /^[A-Za-z0-9-]{1,128}$/;

/**
 * Turn a policy as AgentCore takes it into what the local engine takes. Three changes,
 * nothing else, so the files in policies/ stay the ones you would upload:
 *   1. {{GATEWAY_ARN}} becomes the gateway's ARN.
 *   2. principal.hasTag("mandate") / principal.getTag("mandate") become an attribute
 *      check, because the local authorizer takes entity attributes, not tags.
 *   3. eventResource becomes callerResource: the same field under the name Dogwood's
 *      default event schema uses (AgentCore's schema calls it eventResource).
 * @param {string} source @param {string} gatewayArn
 */
export function toLocalDialect(source, gatewayArn) {
  return source
    .replaceAll('{{GATEWAY_ARN}}', gatewayArn)
    .replaceAll('principal.hasTag("mandate")', 'principal has mandate')
    .replaceAll('principal.getTag("mandate")', 'principal.mandate')
    .replace(/\beventResource(\s*:)/g, 'callerResource$1');
}

/**
 * Read policy files by name from policies/ and join them into one policy set.
 * @param {string[]} names e.g. ['01-triage-can-read.cedar']
 */
export function loadPolicies(names) {
  return names.map((n) => `// ${n}\n` + readFileSync(join(here, 'policies', n), 'utf8')).join('\n');
}

/** Every policy file in policies/, in order. */
export const ALL_POLICIES = readdirSync(join(here, 'policies')).filter((n) => /\.(cedar|dw)$/.test(n)).sort();

/**
 * A rule annotated with this asks a human instead of refusing: when every rule that
 * decided a deny carries it, the gate answers ASK. Dogwood keeps annotations but never
 * matches on them, so the engine's verdict is still deny; the gate reads the policy text.
 * Used by the spike in manifest-spike/; the four policies of this demo do not carry it.
 */
export const ASK_ANNOTATION = /@manifest\(\s*"ask"\s*\)/;

/**
 * @typedef {{ id: string, mandate?: string }} Caller  who the token says is calling
 * @typedef {(input: Record<string, any>) => Record<string, any>} ToolImpl
 * @typedef {'allow' | 'deny' | 'ask'} Decision
 * @typedef {{ allowed: boolean, decision: Decision, reason: string, output?: Record<string, any>, context?: Record<string, any> }} CallResult
 * @typedef {(input: Record<string, any>, output: Record<string, any> | undefined) => { action: string, input: Record<string, any> } | undefined} Hook
 *   runs after a tool succeeded; what it returns is recorded as a history-only event
 * @typedef {(tool: string, input: Record<string, any>) => Record<string, Record<string, any>>} Facts
 *   context groups the host computes for a call (never written by the agent)
 */

/**
 * Create a gate in front of some tools.
 * @param {object} options
 * @param {string} options.policies       policy set, in the AgentCore dialect
 * @param {Record<string, ToolImpl>} options.tools  "<Target>___<tool>" -> implementation
 * @param {string} [options.gatewayArn]
 * @param {() => number} [options.clock]  seconds; defaults to wall time
 * @param {string} [options.schema]       action schema text; defaults to schema.cedarschema
 * @param {Record<string, Hook>} [options.hooks]  tool -> hook that records an event after it
 * @param {Facts} [options.facts]         host-computed context groups, e.g. a call hash
 * @param {string} [options.providers]    providers.json text (information providers)
 */
export function createGate({ policies, tools, gatewayArn = LOCAL_GATEWAY_ARN, clock, schema, hooks = {}, facts, providers }) {
  const source = toLocalDialect(policies, gatewayArn);
  const actionSchema = schema ?? readFileSync(join(here, 'schema.cedarschema'), 'utf8');

  // Refuse to start on a policy set the engine finds any problem with, the way
  // validationMode FAIL_ON_ANY_FINDINGS refuses to create one in AgentCore.
  const report = dw.validate(source, actionSchema, null, providers ?? null);
  if (!report.passed) {
    throw new Error('policy set does not validate:\n' + report.errors.map((e) => '  ' + e.message).join('\n'));
  }
  const temporal = /\b(?:when|unless)\s+temporal\b/.test(policies);

  // Map rule index -> a readable name (the first comment line above each rule, which
  // loadPolicies() sets to the policy's file name) and whether the rule asks. Annotations
  // sit between the comments and the rule. `\r?` keeps it working on a CRLF checkout.
  const ruleMatches = [...policies.matchAll(/((?:^\/\/.*\r?\n)*)((?:\s*@\w+(?:\(\s*"[^"]*"\s*\))?)*)\s*(?:permit|forbid)\s*\(/gm)];
  const ruleInfo = ruleMatches.map((m, i) => {
    const first = m[1].split('\n')[0].replace(/^\/\/\s*/, '').trim();
    return { name: first || `rule ${i}`, ask: ASK_ANNOTATION.test(m[2]) };
  });

  // An asking rule's deny may only become ASK if the call would be allowed without the
  // asking rules: a person's approval cannot stand in for a missing permit. Dogwood's
  // verdict does not say that (a matching forbid is named even when no permit applies),
  // so the gate keeps a shadow history per session, decided by the policy set minus the
  // asking rules, fed the same events.
  let shadowSource;
  if (ruleInfo.some((r) => r.ask)) {
    let kept = '';
    ruleMatches.forEach((m, i) => {
      const end = i + 1 < ruleMatches.length ? /** @type {number} */ (ruleMatches[i + 1].index) : policies.length;
      if (!ruleInfo[i].ask) kept += policies.slice(/** @type {number} */ (m.index), end);
    });
    shadowSource = toLocalDialect(kept, gatewayArn);
  }

  /**
   * @typedef {{ auth: import('@aws/dogwood-wasm').DogwoodAuthorizer, shadow?: import('@aws/dogwood-wasm').DogwoodAuthorizer }} History
   */
  /** One authorizer per (principal, session id): one ordered history each. */
  /** @type {Map<string, History>} */
  const sessions = new Map();
  let lastTime = 0;
  const now = () => {
    const t = clock ? clock() : Math.floor(Date.now() / 1000);
    lastTime = Math.max(lastTime, t);
    return lastTime;
  };

  /** @param {Caller} caller @param {string} sessionId @returns {History} */
  function historyFor(caller, sessionId) {
    const key = JSON.stringify([caller.id, sessionId]);
    let h = sessions.get(key);
    if (!h) {
      h = { auth: new dw.DogwoodAuthorizer(source, actionSchema, null, providers ?? null) };
      if (shadowSource !== undefined) h.shadow = new dw.DogwoodAuthorizer(shadowSource, actionSchema, null, providers ?? null);
      sessions.set(key, h);
    }
    return h;
  }

  /**
   * Feed one event to a session's history and its shadow. Throws as isAuthorized does,
   * in which case neither history took the event.
   * @param {History} h @param {import('@aws/dogwood-wasm').EventInput} ev
   */
  function feed(h, ev) {
    const main = h.auth.isAuthorized(ev);
    const shadow = h.shadow ? h.shadow.isAuthorized(ev) : undefined;
    return { main, shadow };
  }

  /**
   * Ask the gate to run one tool call. Never throws: every failure is a deny.
   * @param {Caller} caller
   * @param {string | undefined} sessionId  the client-set policy session id
   * @param {string} tool  "<Target>___<tool>"
   * @param {Record<string, any>} input
   * @returns {CallResult}
   */
  function call(caller, sessionId, tool, input) {
    /** @param {string} reason @returns {CallResult} */
    const deny = (reason) => ({ allowed: false, decision: 'deny', reason });
    try {
      const bad = badSession(sessionId);
      if (bad) return deny(bad);
      const impl = Object.hasOwn(tools, tool) ? tools[tool] : undefined;
      const h = historyFor(caller, sessionId ?? '');
      const action = `AgentCore::Action::${tool}`;
      if (!impl || !h.auth.actions.includes(action)) {
        return deny(`unknown tool ${tool}`);
      }

      const extra = facts ? facts(tool, input) : {};
      const event = { ...eventBase(caller, action), logged: { input }, context: { ...extra, input } };

      const { main: decision, shadow } = feed(h, { ...event, kind: 'request', timestamp: now() });
      if (!decision || !decision.allowed || decision.errors.length > 0) {
        feed(h, { ...event, kind: 'error', timestamp: now() });
        if (decision?.errors.length) return deny(decision.errors.join('; '));
        const rules = decision?.determining_rules ?? [];
        // ASK only when every rule that decided the deny asks, and the call would be
        // allowed without them. Any plain forbid, or no permit at all, stays a deny.
        if (rules.length > 0 && rules.every((i) => ruleInfo[i]?.ask) && shadow?.allowed) {
          return { allowed: false, decision: 'ask', reason: explain(rules, 'held for a human'), context: event.context };
        }
        return deny(explain(rules));
      }

      let output;
      try {
        output = impl(input);
      } catch (err) {
        feed(h, { ...event, kind: 'error', timestamp: now() });
        return { allowed: true, decision: 'allow', reason: `allowed, but the tool failed: ${/** @type {Error} */ (err).message}` };
      }
      // Record the response so later temporal rules can see it. The tool has already
      // run, so a failure here is reported, not turned into a deny.
      let note = '';
      try {
        feed(h, { ...event, kind: 'response', logged: { input, ...(output ? { output } : {}) }, timestamp: now() });
      } catch (err) {
        note = ` (response not recorded: ${/** @type {Error} */ (err).message})`;
      }
      // A hook turns "this tool ran" into a named event that policies can watch.
      const hook = Object.hasOwn(hooks, tool) ? hooks[tool] : undefined;
      const emitted = hook ? hook(input, output) : undefined;
      if (emitted && !record(caller, sessionId, emitted.action, emitted.input)) {
        note += ` (hook event ${emitted.action} not recorded)`;
      }
      return { allowed: true, decision: 'allow', reason: explain(decision.determining_rules, 'allowed') + note, output };
    } catch (err) {
      // Malformed input, a schema mismatch, an engine trap: no decision means deny.
      return deny(`fail-closed: ${/** @type {Error} */ (err).message}`);
    }
  }

  /** @param {string | undefined} sessionId @returns {string | undefined} why it is refused */
  function badSession(sessionId) {
    if (temporal && (sessionId === undefined || sessionId === '')) {
      return 'no policy session id (required when a temporal policy is loaded)';
    }
    if (sessionId !== undefined && !SESSION_ID.test(sessionId)) return 'malformed policy session id';
    return undefined;
  }

  /** @param {Caller} caller @param {string} action */
  function eventBase(caller, action) {
    const principal = { type: 'AgentCore::OAuthUser', id: caller.id };
    const resource = { type: 'AgentCore::Gateway', id: gatewayArn };
    const entities = [{ type: principal.type, id: caller.id, attrs: caller.mandate === undefined ? {} : { mandate: caller.mandate } }];
    return { action, principal, resource, entities };
  }

  /**
   * Record a history-only event in one session on the host's word: a hook firing, or a
   * person's approval. This is not a tool, so the agent cannot reach it. Returns false,
   * recording nothing, for a bad session id or an event the schema does not declare.
   * @param {Caller} caller  whose history the event goes into
   * @param {string | undefined} sessionId
   * @param {string} action  "<Target>___<name>", declared in the schema
   * @param {Record<string, any>} input
   */
  function record(caller, sessionId, action, input) {
    if (badSession(sessionId)) return false;
    try {
      const event = { ...eventBase(caller, `AgentCore::Action::${action}`), logged: { input }, context: { input } };
      feed(historyFor(caller, sessionId ?? ''), { ...event, kind: 'response', timestamp: now() });
      return true;
    } catch {
      return false;
    }
  }

  /** Name the rules behind a decision by their position in the policy set. */
  function explain(/** @type {number[]} */ rules, verb = 'denied') {
    if (rules.length === 0) return verb === 'allowed' ? 'allowed' : 'denied: no policy permits it';
    return `${verb} by ${rules.map((i) => ruleInfo[i]?.name ?? `rule ${i}`).join(', ')}`;
  }

  return {
    call,
    record,
    /** How many separate histories the gate holds. */
    get sessionCount() { return sessions.size; },
    close() { for (const h of sessions.values()) { h.auth.free(); h.shadow?.free(); } sessions.clear(); },
  };
}
