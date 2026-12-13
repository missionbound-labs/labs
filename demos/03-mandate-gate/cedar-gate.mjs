// @ts-check
// A Cedar gate in front of MCP tools/call.
//
// Every tools/call becomes one Cedar request:
//   principal = AgentCore::OAuthUser::"<user id>"   (with the session's tags, e.g. mandate)
//   action    = AgentCore::Action::"OpsTools___<tool name>"
//   resource  = AgentCore::Gateway::"<gateway ARN>"
//   context   = { input: <the tool's arguments> }
// The decision is made here, in code, outside the model's prompt. The tool runs only on ALLOW.
//
// Fail closed: anything other than a clean "allow" from Cedar is DENY, with a reason.

import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

/** A placeholder: the gate never talks to AWS. In AgentCore this is your Gateway's ARN. */
export const GATEWAY_ARN = 'arn:aws:bedrock-agentcore:us-east-1:000000000000:gateway/lab04-placeholder';
export const TARGET = 'OpsTools';
export const CEDAR_MISSING =
  'The package @cedar-policy/cedar-wasm is not installed. Run `npm install` in demos/03-mandate-gate.';

/** @typedef {typeof import('@cedar-policy/cedar-wasm/nodejs')} Cedar */
/** @typedef {{ decision: 'ALLOW' | 'DENY', policies: string[], reason: string }} Verdict */
/** @typedef {Record<string, Record<string, string>>} Users  user id -> session tags */

/** @returns {Promise<Cedar | null>} null when the package is not installed */
export async function loadCedar() {
  try {
    return await import('@cedar-policy/cedar-wasm/nodejs');
  } catch (err) {
    const code = /** @type {NodeJS.ErrnoException} */ (err).code;
    if (code === 'ERR_MODULE_NOT_FOUND' || code === 'MODULE_NOT_FOUND') return null;
    throw err;
  }
}

/**
 * Read the schema and every *.cedar file of a folder. The policy id is the file name.
 * @param {string} [dir]
 * @returns {{ schema: string, policies: Record<string, string> }}
 */
export function readPolicyDir(dir = join(here, 'policies')) {
  const schema = readFileSync(join(dir, 'schema.cedarschema'), 'utf8');
  /** @type {Record<string, string>} */
  const policies = {};
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.cedar')).sort()) {
    policies[basename(file, '.cedar')] = readFileSync(join(dir, file), 'utf8');
  }
  return { schema, policies };
}

/**
 * The text of a thrown value, for a reason. Never throws itself.
 * @param {unknown} err
 */
function describe(err) {
  try {
    return err instanceof Error ? String(err.message) : 'a non-Error value was thrown';
  } catch {
    return 'an error that cannot be printed';
  }
}

/** @param {{ message: string }[]} errors */
const messages = (errors) => errors.map((e) => e.message).join('; ');

/**
 * @param {string} reason
 * @param {string[]} [policies]
 * @returns {Verdict}
 */
const deny = (reason, policies = []) => ({ decision: 'DENY', policies, reason });

/**
 * @param {object} options
 * @param {Cedar | null} options.cedar     from loadCedar(); null makes every call DENY
 * @param {string} options.schema          Cedar schema text
 * @param {Record<string, string>} options.policies  policy id -> Cedar text, may contain {{GATEWAY_ARN}}
 * @param {Users} options.users            the users the gateway knows, with their session tags
 * @param {string} [options.gatewayArn]
 */
export function createGate({ cedar, schema, policies, users, gatewayArn = GATEWAY_ARN }) {
  /** Why the gate cannot decide at all; null when it is healthy. @type {string | null} */
  let broken = null;
  /** @type {Record<string, string>} */
  const filled = {};
  for (const [id, text] of Object.entries(policies)) filled[id] = text.replaceAll('{{GATEWAY_ARN}}', gatewayArn);
  /** @type {Set<string>} */
  let actions = new Set();

  if (!cedar) {
    broken = CEDAR_MISSING;
  } else {
    try {
      // 1. The schema must parse.
      const parsed = cedar.schemaToJson(schema);
      if (parsed.type !== 'success') {
        broken = `schema error: ${messages(parsed.errors)}`;
      } else {
        actions = new Set(Object.values(parsed.json).flatMap((ns) => Object.keys(ns.actions ?? {})));
        // 2. The policies must parse and validate against the schema, strictly.
        const v = cedar.validate({ schema, policies: { staticPolicies: filled }, validationSettings: { mode: 'strict' } });
        if (v.type !== 'success') {
          broken = `policy error: ${messages(v.errors)}`;
        } else if (v.validationErrors.length) {
          broken = `policy does not match the schema: ${v.validationErrors
            .map((e) => `${e.policyId}: ${e.error.message}`)
            .join('; ')}`;
        }
      }
    } catch (err) {
      // cedar-wasm throws on some schemas instead of answering (a very deeply nested one, for one).
      broken = `cedar could not check the schema and policies: ${describe(err)}`;
    }
  }

  /**
   * Decide one MCP request for one user. Never throws: any exception is DENY.
   * @param {string} userId  who the agent acts for (from the session's OAuth token)
   * @param {any} request    a JSON-RPC request as JSON-parsed data (any JSON value); an object
   *                         built in-process with getters or toJSON is outside the contract
   * @returns {Verdict}
   */
  function authorize(userId, request) {
    try {
      return decide(userId, request);
    } catch (err) {
      return deny(`gate error: ${describe(err)}`);
    }
  }

  /**
   * @param {string} userId
   * @param {any} request
   * @returns {Verdict}
   */
  function decide(userId, request) {
    if (broken || !cedar) return deny(`gate cannot evaluate: ${broken ?? CEDAR_MISSING}`);
    if (request?.method !== 'tools/call') return deny(`not a tools/call request: ${String(request?.method)}`);
    const name = request.params?.name;
    if (typeof name !== 'string' || !name) return deny('tools/call without a tool name');
    const action = `${TARGET}___${name}`;
    // Cedar would reject an undeclared action too; checking first gives a clearer reason.
    if (!actions.has(action)) return deny(`unknown action: ${action} is not in the schema`);
    // A principal missing from the entity store has no tags, so hasTag("mandate") is false and the
    // mandate forbid does not apply. Cedar would then ALLOW an internal export. The gate does not.
    const tags = Object.hasOwn(users, userId) ? users[userId] : undefined;
    if (!tags) return deny(`unknown principal: ${userId} is not a known user`);

    /** @type {ReturnType<Cedar['isAuthorized']>} */
    let answer;
    try {
      answer = cedar.isAuthorized({
        principal: { type: 'AgentCore::OAuthUser', id: userId },
        action: { type: 'AgentCore::Action', id: action },
        resource: { type: 'AgentCore::Gateway', id: gatewayArn },
        context: { input: request.params?.arguments ?? {} },
        schema,
        validateRequest: true,
        policies: { staticPolicies: filled },
        entities: [
          { uid: { type: 'AgentCore::OAuthUser', id: userId }, attrs: {}, parents: [], tags },
          { uid: { type: 'AgentCore::Gateway', id: gatewayArn }, attrs: {}, parents: [] },
        ],
      });
    } catch (err) {
      // cedar-wasm throws on some inputs instead of answering (deeply nested arguments, for one).
      return deny(`cedar could not evaluate the request: ${describe(err)}`);
    }
    if (answer.type !== 'success') return deny(`request rejected by the schema: ${messages(answer.errors)}`);

    const { decision, diagnostics } = answer.response;
    // Cedar skips a policy whose evaluation errors. If that policy is a forbid, a permit can win.
    // So any evaluation error is DENY here.
    if (diagnostics.errors.length) {
      const ids = diagnostics.errors.map((e) => e.policyId);
      return deny(
        `policy evaluation error in ${ids.join(', ')}: ${messages(diagnostics.errors.map((e) => e.error))}`,
        ids,
      );
    }
    if (decision === 'allow') {
      return { decision: 'ALLOW', policies: diagnostics.reason, reason: `permitted by ${diagnostics.reason.join(', ')}` };
    }
    if (diagnostics.reason.length) return deny(`forbidden by ${diagnostics.reason.join(', ')}`, diagnostics.reason);
    return deny('no permit applies (default deny)');
  }

  return { authorize, broken: () => broken };
}

/**
 * Put the gate in front of an MCP server. tools/list passes through; tools/call runs only on ALLOW;
 * any other request gets an error and never reaches the server. Requests are JSON-parsed data:
 * an object built in-process (getters, toJSON) may make it throw or show Cedar and the tool
 * different arguments. A JSON request near the engine's string size limit can make it throw
 * while it builds the DENY response; no tool runs. Cap the request size before the gate.
 * On DENY the tool is never called, and the agent gets a JSON-RPC error that carries the verdict.
 * @param {{ authorize: (userId: string, request: any) => Verdict }} gate
 * @param {{ handle: (request: any) => any }} server
 * @param {string} userId
 * @param {(entry: { request: any, verdict: Verdict }) => void} [onDecision]
 */
export function guard(gate, server, userId, onDecision) {
  return {
    /** @param {any} request */
    handle(request) {
      if (request?.method === 'tools/list') return server.handle(request);
      if (request?.method !== 'tools/call') {
        return { jsonrpc: '2.0', id: request?.id, error: { code: -32601, message: 'only tools/list and tools/call pass the gate' } };
      }
      const verdict = gate.authorize(userId, request);
      onDecision?.({ request, verdict });
      if (verdict.decision !== 'ALLOW') {
        return { jsonrpc: '2.0', id: request.id, error: { code: -32001, message: `DENY: ${verdict.reason}`, data: verdict } };
      }
      return server.handle(request);
    },
  };
}
