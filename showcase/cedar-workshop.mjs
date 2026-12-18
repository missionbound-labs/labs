// @ts-check
import { readFileSync } from 'node:fs';
import { createGate, loadCedar, readPolicyDir, GATEWAY_ARN } from '../demos/03-mandate-gate/cedar-gate.mjs';

const users = JSON.parse(readFileSync(new URL('../demos/03-mandate-gate/users.json', import.meta.url),'utf8'));
const { schema, policies } = readPolicyDir();
const name = 'forbid-writes-under-read-only-triage';
const { [name]: original, ...base } = policies;
const expand = text => text.replaceAll('{{GATEWAY_ARN}}', GATEWAY_ARN);
export const starter = {
  rule: expand(original.slice(original.indexOf('forbid ('))).trim(),
  fixed: Object.values(base).map(expand).join('\n'),
  schema
};

/** @typedef {[string,Record<string,string>]} ToolCall */
/** @type {ToolCall} */
const read = ['read_ticket_logs', {ticket_id:'T-7'}];
/** @param {string} destination @returns {ToolCall} */
const exportTo = destination => ['export_s3_bucket', {source:'logs',destination}];
const internal = exportTo('s3://lab04-internal-reports');
/** @type {Array<[string,string,ToolCall,string]>} */
const cases = [
  ['Triage reads ticket logs', 'triage-agent', read, 'ALLOW'],
  ['Triage exports internally', 'triage-agent', internal, 'DENY'],
  ['Operations exports internally', 'ops-exporter', internal, 'ALLOW'],
  ['Operations exports externally', 'ops-exporter', exportTo('s3://outside'), 'DENY'],
  ['Unknown user reads logs', 'unknown', read, 'DENY']
];

// Only evaluate fixed requests. No client-provided entities, schemas, file names or dispatch.
/** @param {string} rule */
export async function checkDraft(rule) {
  if (typeof rule !== 'string' || rule.length > 1400) throw RangeError();
  const cedar = await loadCedar();
  const draft = rule.trim() ? {...base, [name]:rule} : base;
  const gate = createGate({cedar,schema,policies:draft,users});
  if (gate.broken()) return {error:gate.broken()};
  const rows = cases.map(([label,user,[tool,args],expected])=>{
    const verdict = gate.authorize(user,{method:'tools/call',params:{name:tool,arguments:args}});
    const pass = verdict.decision === expected && !/error|rejected|could not/i.test(verdict.reason);
    return {label,expected,actual:verdict.decision,reason:verdict.reason,pass};
  });
  return {rows};
}
