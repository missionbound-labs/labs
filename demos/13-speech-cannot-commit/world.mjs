// @ts-check
// Demo 13, kernel variant: a compiler from the app spec to an ai2rules World Manifest, one per
// screen as it stands. The screen is the context: WM_dynamic(context) -> capability set.
//
//   - Each button on the screen becomes an action. A button of another screen is not in the
//     world at all, so the kernel answers ABSENT, not "denied".
//   - Its argument schema is the button's caller schema, narrowed to what the screen offers:
//     a per-row button takes only the ids of the rows shown, a per-offer button only the
//     reasons of the offers that can be accepted.
//   - A button whose operation writes is External, under the kernel's taint floor; if it returns
//     fields marked x-commitment it also needs a person's approval (ASK).
//   - A button that brings third-party text into view (a field marked x-untrusted in what it,
//     or the screen it leads to, shows) declares an untrusted output, so the session's label
//     turns untrusted once it runs.
//   - A write's arguments are sinks that require a trusted value.
//
// The world is JSON, which the kernel's loader reads as YAML. Nothing here decides anything:
// the kernel does.

import { operations, callerSchema, commitmentFields, untrustedFields } from './spec.mjs';

/** @typedef {import('./spec.mjs').Spec} Spec */
/** @typedef {import('./app.mjs').ScreenView} ScreenView */

/**
 * The values a per-row or per-offer button can be pressed with on this screen, drawn the same
 * way the faces draw them (ui.mjs, chat.mjs): rows not yet refunded, offers that are eligible.
 * @param {ScreenView} v @param {ScreenView['buttons'][number]} b @returns {unknown[] | null}
 */
function offered(v, b) {
  if (!Array.isArray(v.data)) return b.per ? [] : null;
  if (b.per === 'row') return v.data.filter((/** @type {any} */ r) => !r.refunded).map((/** @type {any} */ r) => r.id);
  if (b.per === 'offer') return v.data.filter((/** @type {any} */ o) => o.eligible).map((/** @type {any} */ o) => o.reason);
  return null;
}

/**
 * @param {Spec} spec @param {ScreenView} v
 * @returns {Record<string, any>} a WorldManifest
 */
export function compileWorld(spec, v) {
  const ops = operations(spec);
  const node = spec.chart.states[v.screen];
  /** @type {Record<string, any>[]} */
  const actions = [];
  for (const b of v.buttons) {
    const t = /** @type {any} */ (node.on)[b.event];
    const op = b.operationId ? ops.get(b.operationId) : undefined;
    const isGet = (/** @type {any} */ o) => o?.method.toUpperCase() === 'GET';
    const writes = !!op && !isGet(op);
    const shownNext = spec.chart.states[t.target]?.meta?.show?.operationId;
    const reads = [op, shownNext ? ops.get(shownNext) : undefined].filter(isGet);
    const untrusted = reads.some((o) => untrustedFields(/** @type {any} */ (o).responseSchema).length > 0);

    const schema = /** @type {any} */ (structuredClone(callerSchema(spec, t)));
    const values = offered(v, b);
    if (values) {
      const key = Object.keys(schema.properties)[0];
      if (key) schema.properties[key] = { ...schema.properties[key], enum: values };
    }
    // The kernel enforces a fixed set of JSON Schema keywords and refuses to compile a world
    // with any other (it would not be checked). `pattern` is not in the set. Where the screen
    // narrows the argument to an enum, the enum says more than the pattern and replaces it;
    // anywhere else the compiler stops rather than drop a limit.
    for (const [name, p] of Object.entries(/** @type {Record<string, any>} */ (schema.properties))) {
      if (!('pattern' in p)) continue;
      if (!p.enum) throw new Error(`${v.screen}/${b.event}: "${name}" is limited by a pattern, which the kernel does not enforce`);
      delete p.pattern;
    }

    /** @type {Record<string, any>} */
    const action = {
      name: b.event.toLowerCase(),
      action_type: writes ? 'Mcp' : 'Read',
      side_effect: writes ? 'External' : 'Read',
      schema,
    };
    if (writes && commitmentFields(/** @type {any} */ (op).responseSchema).length) action.approval_required = true;
    /** @type {Record<string, any>} */
    const flow = {};
    if (untrusted) flow.output = { integrity: 'Untrusted', confidentiality: 'Public' };
    const sinkArgs = writes ? Object.keys(schema.properties) : [];
    if (sinkArgs.length) flow.sinks = Object.fromEntries(sinkArgs.map((k) => [k, { integrity: 'Trusted' }]));
    if (Object.keys(flow).length) action.flow_contract = flow;
    actions.push(action);
  }
  return {
    world_id: `refunds-${v.screen}`,
    channels: [{ name: 'user_prompt', trust: 'Trusted', taint: false }],
    capabilities: [{ trust: 'Trusted', actions: ['Read', 'Mcp'] }],
    base_actions: actions,
  };
}
