// @ts-check
// Would AgentCore Policy take these policy files? There is no AgentCore here, so this
// checks what can be checked offline:
//   1. the constraints the AgentCore documentation states (December 2026), rule by rule;
//   2. validation by the Dogwood engine against the schema AgentCore would generate
//      (schema.agentcore.cedarschema: MCP tools only, context.input only), the way
//      validationMode FAIL_ON_ANY_FINDINGS refuses a policy that does not validate.
// "unverified" marks a point the documentation does not cover; only a live policy
// engine can settle it.

import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { toLocalDialect, LOCAL_GATEWAY_ARN } from '../gate.mjs';

/** @type {typeof import('@aws/dogwood-wasm')} */
const dw = createRequire(import.meta.url)('@aws/dogwood-wasm');
const here = dirname(fileURLToPath(import.meta.url));

/** Event kinds AgentCore records: request, response, error. Nothing else. */
const KINDS = new Set(['request', 'response', 'error']);
/** The only provider the AgentCore documentation names. */
const BUILT_IN_PROVIDER = /^BedrockGuardrails::/;
/** AgentCore quotas: windows at most 24h, at most 3 temporal operators per policy. */
const MAX_WINDOW_S = 24 * 3600;
const MAX_TEMPORAL_OPS = 3;
const UNIT = /** @type {Record<string, number>} */ ({ s: 1, m: 60, h: 3600, d: 86400 });

/**
 * @typedef {{ name: string, errors: string[], unverified: string[] }} CheckResult
 */

/**
 * Check one policy file's text.
 * @param {string} name
 * @param {string} text  in the AgentCore dialect, as in policies/
 * @param {string} schema  the AgentCore-shaped action schema
 * @returns {CheckResult}
 */
export function checkPolicy(name, text, schema) {
  /** @type {string[]} */ const errors = [];
  /** @type {string[]} */ const unverified = [];
  const code = text.replace(/^\s*\/\/.*$/gm, '');
  const tools = new Set([...schema.matchAll(/action\s+"([^"]+)"/g)].map((m) => m[1]));

  for (const m of new Set([...code.matchAll(/AgentCore::Action::"([^"]+)"/g)].map((m) => m[1]))) {
    if (!tools.has(m)) errors.push(`${m} is not a gateway tool: the engine records events only for tool calls through the gateway`);
  }
  for (const m of new Set([...code.matchAll(/::Action::"[^"]+"::(\w+)/g)].map((m) => m[1]))) {
    if (!KINDS.has(m)) errors.push(`event kind ${m}: AgentCore has request, response and error only`);
  }
  for (const m of new Set([...code.matchAll(/\bcontext\.(\w+)/g)].map((m) => m[1]))) {
    if (m !== 'input') errors.push(`context.${m}: AgentCore offers context.input only`);
  }
  for (const m of code.matchAll(/::Action::"[^"]+"::\w+\s*\{([^}]*)\}/g)) {
    if (!/\beventResource\s*:/.test(m[1])) errors.push('a temporal predicate without eventResource: resource, which AgentCore requires');
  }
  for (const m of code.matchAll(/\bwithin\s+(\d+)([smhd])\b/g)) {
    if (Number(m[1]) * UNIT[m[2]] > MAX_WINDOW_S) errors.push(`window ${m[1]}${m[2]} is over AgentCore's 24h limit`);
  }
  const ops = (code.match(/\b(formerly|previous|since)\b/g) ?? []).length;
  if (ops > MAX_TEMPORAL_OPS) errors.push(`${ops} temporal operators, AgentCore allows ${MAX_TEMPORAL_OPS} per policy`);

  // Providers: what the policy calls, as the engine's own parser reports it.
  let providers = [];
  try {
    providers = dw.checkParse(text).policies.flatMap((p) => p.provider_invocations);
  } catch (err) {
    errors.push(`does not parse: ${/** @type {Error} */ (err).message}`);
  }
  for (const p of new Set(providers)) {
    if (!BUILT_IN_PROVIDER.test(p)) errors.push(`information provider ${p}: AgentCore documents only its built-in Bedrock Guardrails provider`);
  }

  // Validation against the AgentCore-shaped schema, with no custom providers declared.
  try {
    const report = dw.validate(toLocalDialect(text, LOCAL_GATEWAY_ARN), schema);
    for (const e of report.errors) errors.push(`validation: ${e.message}`);
  } catch (err) {
    errors.push(`validation: ${/** @type {Error} */ (err).message}`);
  }

  for (const m of new Set([...code.matchAll(/^\s*@(\w+)/gm)].map((m) => m[1]))) {
    unverified.push(`annotation @${m}: Cedar's grammar allows it and Dogwood keeps it, but the AgentCore documentation does not mention annotations`);
  }
  return { name, errors: [...new Set(errors)], unverified };
}

/**
 * Check every policy the spike uses: Demo 04's read and comment rules, and every file in
 * this folder's policies/.
 * @param {string} [schema]
 * @returns {CheckResult[]}
 */
export function checkForAgentCore(schema = readFileSync(join(here, 'schema.agentcore.cedarschema'), 'utf8')) {
  const files = [
    ...['01-triage-can-read.cedar', '02-triage-can-comment.cedar'].map((n) => join(here, '..', 'policies', n)),
    ...readdirSync(join(here, 'policies')).filter((n) => /\.(cedar|dw)$/.test(n)).sort().map((n) => join(here, 'policies', n)),
  ];
  return files.map((f) => checkPolicy(f.split(/[\\/]/).pop() ?? f, readFileSync(f, 'utf8'), schema));
}
