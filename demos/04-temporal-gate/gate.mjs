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
 * @typedef {{ id: string, mandate?: string }} Caller  who the token says is calling
 * @typedef {(input: Record<string, any>) => Record<string, any>} ToolImpl
 * @typedef {{ allowed: boolean, reason: string, output?: Record<string, any> }} CallResult
 */

/**
 * Create a gate in front of some tools.
 * @param {object} options
 * @param {string} options.policies       policy set, in the AgentCore dialect
 * @param {Record<string, ToolImpl>} options.tools  "<Target>___<tool>" -> implementation
 * @param {string} [options.gatewayArn]
 * @param {() => number} [options.clock]  seconds; defaults to wall time
 */
export function createGate({ policies, tools, gatewayArn = LOCAL_GATEWAY_ARN, clock }) {
  const source = toLocalDialect(policies, gatewayArn);
  const actionSchema = readFileSync(join(here, 'schema.cedarschema'), 'utf8');

  // Refuse to start on a policy set the engine finds any problem with, the way
  // validationMode FAIL_ON_ANY_FINDINGS refuses to create one in AgentCore.
  const report = dw.validate(source, actionSchema);
  if (!report.passed) {
    throw new Error('policy set does not validate:\n' + report.errors.map((e) => '  ' + e.message).join('\n'));
  }
  const temporal = /\bwhen\s+temporal\b/.test(policies);

  /** One authorizer per (principal, session id): one ordered history each. */
  /** @type {Map<string, import('@aws/dogwood-wasm').DogwoodAuthorizer>} */
  const sessions = new Map();
  let lastTime = 0;
  const now = () => {
    const t = clock ? clock() : Math.floor(Date.now() / 1000);
    lastTime = Math.max(lastTime, t);
    return lastTime;
  };

  /** @param {Caller} caller @param {string} sessionId */
  function historyFor(caller, sessionId) {
    const key = JSON.stringify([caller.id, sessionId]);
    let auth = sessions.get(key);
    if (!auth) {
      auth = new dw.DogwoodAuthorizer(source, actionSchema);
      sessions.set(key, auth);
    }
    return auth;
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
    try {
      if (temporal && (sessionId === undefined || sessionId === '')) {
        return { allowed: false, reason: 'no policy session id (required when a temporal policy is loaded)' };
      }
      if (sessionId !== undefined && !SESSION_ID.test(sessionId)) {
        return { allowed: false, reason: 'malformed policy session id' };
      }
      const impl = Object.hasOwn(tools, tool) ? tools[tool] : undefined;
      const auth = historyFor(caller, sessionId ?? '');
      const action = `AgentCore::Action::${tool}`;
      if (!impl || !auth.actions.includes(action)) {
        return { allowed: false, reason: `unknown tool ${tool}` };
      }

      const principal = { type: 'AgentCore::OAuthUser', id: caller.id };
      const resource = { type: 'AgentCore::Gateway', id: gatewayArn };
      const entities = [{ type: principal.type, id: caller.id, attrs: caller.mandate === undefined ? {} : { mandate: caller.mandate } }];
      const event = { action, principal, resource, entities, logged: { input }, context: { input } };

      const decision = auth.isAuthorized({ ...event, kind: 'request', timestamp: now() });
      if (!decision || !decision.allowed || decision.errors.length > 0) {
        auth.isAuthorized({ ...event, kind: 'error', timestamp: now() });
        const why = decision?.errors.length ? decision.errors.join('; ') : explain(decision?.determining_rules ?? []);
        return { allowed: false, reason: why };
      }

      let output;
      try {
        output = impl(input);
      } catch (err) {
        auth.isAuthorized({ ...event, kind: 'error', timestamp: now() });
        return { allowed: true, reason: `allowed, but the tool failed: ${/** @type {Error} */ (err).message}` };
      }
      // Record the response so later temporal rules can see it. The tool has already
      // run, so a failure here is reported, not turned into a deny.
      let note = '';
      try {
        auth.isAuthorized({ ...event, kind: 'response', logged: { input, ...(output ? { output } : {}) }, timestamp: now() });
      } catch (err) {
        note = ` (response not recorded: ${/** @type {Error} */ (err).message})`;
      }
      return { allowed: true, reason: explain(decision.determining_rules, 'allowed') + note, output };
    } catch (err) {
      // Malformed input, a schema mismatch, an engine trap: no decision means deny.
      return { allowed: false, reason: `fail-closed: ${/** @type {Error} */ (err).message}` };
    }
  }

  /** Name the rules behind a decision by their position in the policy set. */
  function explain(/** @type {number[]} */ rules, verb = 'denied') {
    if (rules.length === 0) return verb === 'allowed' ? 'allowed' : 'denied: no policy permits it';
    return `${verb} by ${rules.map((i) => policyNames[i] ?? `rule ${i}`).join(', ')}`;
  }

  // Map rule index -> a readable name: the first comment line above each rule, which
  // loadPolicies() sets to the policy's file name.
  const policyNames = [...policies.matchAll(/((?:^\/\/.*\n)*)\s*(?:permit|forbid)\s*\(/gm)].map((m, i) => {
    const first = m[1].split('\n')[0].replace(/^\/\/\s*/, '').trim();
    return first || `rule ${i}`;
  });

  return {
    call,
    /** How many separate histories the gate holds. */
    get sessionCount() { return sessions.size; },
    close() { for (const a of sessions.values()) a.free(); sessions.clear(); },
  };
}
