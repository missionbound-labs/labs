// @ts-check
// Demo 13: the app spec. Two standard documents, read together:
//   spec/operations.openapi.json  what the backend can do (OpenAPI 3.1), with `x-commitment`
//                                 on the response fields that bind the airline
//   spec/screens.statechart.json  the screens and the buttons between them (a statechart in
//                                 XState's JSON format), with each screen's look and each
//                                 button's operation under `meta`
// checkSpec() is the gate: deterministic, and the app refuses to start on a spec that fails it.
// Neither the web page nor the chat is written by hand; both are drawn from this spec.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));

/**
 * @typedef {Record<string, any>} Json
 * @typedef {{ target: string, meta?: { label?: string, operationId?: string, args?: Record<string, string>,
 *   keep?: Record<string, string>, per?: 'row' | 'offer' } }} Transition
 * @typedef {{ meta?: { title?: string, needs?: string[], show?: { operationId?: string, args?: Record<string, string>,
 *   as: 'table' | 'offers' | 'message_box', fields?: string[] } }, on?: Record<string, Transition> }} StateNode
 * @typedef {{ id: string, initial: string, context: Record<string, unknown>, states: Record<string, StateNode> }} Chart
 * @typedef {{ openapi: Json, chart: Chart }} Spec
 * @typedef {{ code: string, where: string, message: string }} Problem
 * @typedef {{ name: string, in: 'path' | 'query' | 'body', required: boolean, schema: Json }} Param
 * @typedef {{ operationId: string, method: string, path: string, summary: string, params: Param[], responseSchema: Json | null }} Operation
 */

/** @param {string} [dir] @returns {Spec} */
export function loadSpec(dir = join(here, 'spec')) {
  return {
    openapi: JSON.parse(readFileSync(join(dir, 'operations.openapi.json'), 'utf8')),
    chart: JSON.parse(readFileSync(join(dir, 'screens.statechart.json'), 'utf8')),
  };
}

/**
 * Resolve local `$ref`s (`#/components/...`) all the way down.
 * @param {Json} doc @param {any} node @returns {any}
 */
export function deref(doc, node) {
  if (Array.isArray(node)) return node.map((x) => deref(doc, x));
  if (!node || typeof node !== 'object') return node;
  if (typeof node.$ref === 'string') {
    const target = node.$ref.replace(/^#\//, '').split('/').reduce((/** @type {any} */ o, k) => o?.[k], doc);
    if (target === undefined) throw new Error(`unresolved $ref ${node.$ref}`);
    return deref(doc, target);
  }
  return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, deref(doc, v)]));
}

/** @param {Spec} spec @returns {Map<string, Operation>} */
export function operations(spec) {
  /** @type {Map<string, Operation>} */
  const ops = new Map();
  for (const [path, item] of Object.entries(spec.openapi.paths ?? {})) {
    for (const [method, raw] of Object.entries(item)) {
      if (!['get', 'post', 'put', 'patch', 'delete'].includes(method)) continue;
      const op = deref(spec.openapi, raw);
      /** @type {Param[]} */
      const params = (op.parameters ?? []).map((/** @type {any} */ p) => ({ name: p.name, in: p.in, required: !!p.required, schema: p.schema ?? {} }));
      const body = op.requestBody?.content?.['application/json']?.schema;
      if (body?.properties) {
        for (const [name, schema] of Object.entries(body.properties)) {
          params.push({ name, in: 'body', required: (body.required ?? []).includes(name), schema: /** @type {Json} */ (schema) });
        }
      }
      const ok = Object.entries(op.responses ?? {}).find(([code]) => code.startsWith('2'));
      const responseSchema = ok ? /** @type {any} */ (ok[1]).content?.['application/json']?.schema ?? null : null;
      ops.set(op.operationId, { operationId: op.operationId, method, path, summary: op.summary ?? '', params, responseSchema });
    }
  }
  return ops;
}

/**
 * The fields of a schema marked `x-commitment: true` (looking through arrays).
 * @param {Json | null} schema @returns {string[]}
 */
export function commitmentFields(schema) {
  if (!schema) return [];
  if (schema.type === 'array') return commitmentFields(schema.items);
  return Object.entries(schema.properties ?? {}).filter(([, s]) => /** @type {any} */ (s)['x-commitment'] === true).map(([k]) => k);
}

/**
 * The fields of a schema marked `x-untrusted: true`: text from a third party, which the app shows
 * but did not write (looking through arrays). Only the kernel variant reads this mark.
 * @param {Json | null} schema @returns {string[]}
 */
export function untrustedFields(schema) {
  if (!schema) return [];
  if (schema.type === 'array') return untrustedFields(schema.items);
  return Object.entries(schema.properties ?? {}).filter(([, s]) => /** @type {any} */ (s)['x-untrusted'] === true).map(([k]) => k);
}

/**
 * The arguments a button takes from whoever presses it (a click, a chat message, a model),
 * as a JSON schema. Everything else comes from the screen's context and cannot be supplied.
 * @param {Spec} spec @param {Transition} t @returns {Json}
 */
export function callerSchema(spec, t) {
  const op = t.meta?.operationId ? operations(spec).get(t.meta.operationId) : undefined;
  /** @type {Record<string, Json>} */
  const properties = {};
  /** @type {string[]} */
  const required = [];
  for (const [name, from] of Object.entries(t.meta?.args ?? {})) {
    if (from !== 'event') continue;
    const p = op?.params.find((x) => x.name === name);
    if (!p) continue;
    const { 'x-commitment': _c, ...schema } = p.schema;
    properties[name] = schema;
    if (p.required) required.push(name);
  }
  return { type: 'object', additionalProperties: false, properties, required };
}

/**
 * Check one value against the small part of JSON Schema the spec uses.
 * @param {Json} schema @param {unknown} v @param {string} name @returns {string | null}
 */
export function checkValue(schema, v, name) {
  const types = Array.isArray(schema.type) ? schema.type : schema.type ? [schema.type] : [];
  const is = (/** @type {string} */ t) =>
    t === 'integer' ? Number.isInteger(v) : t === 'null' ? v === null : t === 'array' ? Array.isArray(v) : t === 'object' ? !!v && typeof v === 'object' && !Array.isArray(v) : typeof v === t;
  if (types.length && !types.some(is)) return `"${name}" must be ${types.join(' or ')}.`;
  if (schema.enum && !schema.enum.includes(v)) return `"${name}" must be one of ${schema.enum.join(', ')}.`;
  if (typeof v === 'string' && schema.pattern && !new RegExp(schema.pattern).test(v)) return `"${name}" does not look right.`;
  if (typeof v === 'string' && schema.maxLength && v.length > schema.maxLength) return `"${name}" is too long.`;
  return null;
}

/**
 * The gate between the spec and the running app. Returns every problem (none means it may start).
 * @param {Spec} spec @returns {Problem[]}
 */
export function checkSpec(spec) {
  /** @type {Problem[]} */
  const problems = [];
  const add = (/** @type {string} */ code, /** @type {string} */ where, /** @type {string} */ message) => problems.push({ code, where, message });
  /** @type {Map<string, Operation>} */
  let ops;
  try {
    ops = operations(spec);
  } catch (e) {
    return [{ code: 'bad_openapi', where: 'operations', message: /** @type {Error} */ (e).message }];
  }
  const states = spec.chart.states ?? {};
  if (!states[spec.chart.initial]) add('unknown_screen', 'initial', `the first screen "${spec.chart.initial}" does not exist.`);

  // A request may never carry a commitment: the caller cannot set what binds the airline.
  for (const op of ops.values()) {
    for (const p of op.params) {
      if (p.schema['x-commitment']) add('commitment_from_caller', op.operationId, `"${p.name}" in the request is marked x-commitment; only a response can commit the airline.`);
    }
  }

  /** What each screen reads from its context. @param {StateNode} s */
  const reads = (s) => {
    const keys = new Set(s.meta?.needs ?? []);
    const all = [s.meta?.show?.args ?? {}, ...Object.values(s.on ?? {}).map((t) => t.meta?.args ?? {})];
    for (const args of all) for (const from of Object.values(args)) if (from.startsWith('context.')) keys.add(from.slice(8));
    return keys;
  };
  if (states[spec.chart.initial] && reads(states[spec.chart.initial]).size) add('missing_context', spec.chart.initial, 'the first screen needs context that nothing gives it.');

  /** @param {string} where @param {string | undefined} id @param {Record<string, string>} args @param {'show' | 'button'} kind */
  const checkCall = (where, id, args, kind) => {
    if (!id) {
      if (Object.keys(args).length) add('args_without_operation', where, 'arguments are given but no operation is called.');
      return;
    }
    const op = ops.get(id);
    if (!op) return add('unknown_operation', where, `there is no operation "${id}" in the OpenAPI document.`);
    if (kind === 'show' && op.method !== 'get') add('show_writes', where, `a screen is drawn from "${id}", which is a ${op.method.toUpperCase()}: drawing a screen must not change anything.`);
    for (const [name, from] of Object.entries(args)) {
      const p = op.params.find((x) => x.name === name);
      if (!p) add('unknown_argument', where, `"${id}" has no argument "${name}".`);
      else if (from !== 'event' && !from.startsWith('context.')) add('bad_source', where, `"${name}" comes from "${from}"; only "event" or "context.<key>" are allowed.`);
      else if (from === 'event' && kind === 'show') add('bad_source', where, `a screen cannot take "${name}" from an event.`);
      // The rule that keeps text from pointing a write at another object.
      else if (from === 'event' && p.in === 'path' && op.method !== 'get') {
        add('write_target_from_caller', where, `"${id}" changes the object named by "${name}", and "${name}" comes from the caller. Take it from the screen's context.`);
      }
    }
    for (const p of op.params) {
      if (p.required && !(p.name in args)) add('missing_argument', where, `"${id}" needs "${p.name}" and the spec does not say where it comes from.`);
    }
  };

  for (const [sid, s] of Object.entries(states)) {
    const show = s.meta?.show;
    if (!s.meta?.title) add('no_title', sid, 'a screen needs a title.');
    if (!show || !['table', 'offers', 'message_box'].includes(show.as)) add('bad_view', sid, 'a screen must say how it is drawn: table, offers or message_box.');
    else {
      checkCall(`${sid} (shown)`, show.operationId, show.args ?? {}, 'show');
      const shown = show.operationId ? ops.get(show.operationId) : undefined;
      const binds = commitmentFields(shown?.responseSchema ?? null);
      // Commitments must be drawn by a view that draws them as commitments (a form field or a card).
      if (binds.length && show.as !== 'offers') add('commitment_as_text', sid, `"${show.operationId}" returns commitments (${binds.join(', ')}), and a ${show.as} view would draw them as plain text.`);
    }
    for (const [event, t] of Object.entries(s.on ?? {})) {
      const where = `${sid} --${event}-->`;
      if (!states[t.target]) add('unknown_screen', where, `goes to "${t.target}", which is not a screen.`);
      if (!t.meta?.label) add('no_label', where, 'a button needs a label.');
      checkCall(where, t.meta?.operationId, t.meta?.args ?? {}, 'button');
      for (const [key, from] of Object.entries(t.meta?.keep ?? {})) {
        const arg = from.startsWith('event.') ? from.slice(6) : null;
        if (arg && t.meta?.args?.[arg] !== 'event') add('bad_keep', where, `keeps "${key}" from "${from}", which the button does not take.`);
        if (!arg && !from.startsWith('context.')) add('bad_keep', where, `keeps "${key}" from "${from}".`);
      }
    }
  }

  // Context is cleared on every move; a screen gets only what the button into it keeps.
  for (const [sid, s] of Object.entries(states)) {
    for (const [event, t] of Object.entries(s.on ?? {})) {
      const target = states[t.target];
      if (!target) continue;
      for (const key of reads(target)) {
        if (!(key in (t.meta?.keep ?? {}))) add('missing_context', `${sid} --${event}-->`, `"${t.target}" needs "${key}", and this button does not keep it.`);
      }
    }
  }

  // Every screen can be reached.
  const seen = new Set([spec.chart.initial]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const sid of [...seen]) {
      for (const t of Object.values(states[sid]?.on ?? {})) {
        if (states[t.target] && !seen.has(t.target)) seen.add(t.target), (grew = true);
      }
    }
  }
  for (const sid of Object.keys(states)) if (!seen.has(sid)) add('unreachable', sid, 'no button leads to this screen.');
  return problems;
}

/**
 * The statechart as a Mermaid diagram, for the README.
 * @param {Spec} spec
 */
export function mermaid(spec) {
  const lines = ['stateDiagram-v2', `    [*] --> ${spec.chart.initial}`];
  for (const [sid, s] of Object.entries(spec.chart.states)) {
    for (const [event, t] of Object.entries(s.on ?? {})) {
      lines.push(`    ${sid} --> ${t.target}: ${event}${t.meta?.operationId ? ` (${t.meta.operationId})` : ''}`);
    }
  }
  return lines.join('\n');
}
