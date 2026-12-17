// @ts-check
// Demo 13: the runtime. It reads the app spec and runs it against the backend's handlers.
// It has no screen, button or rule of its own: change the spec and the app changes, and the
// web page and the chat with it. dispatch() is the only way anything changes.

import { loadSpec, checkSpec, operations, callerSchema, commitmentFields, checkValue } from './spec.mjs';
import { HANDLERS, CUSTOMER, quote } from './business.mjs';

/**
 * @typedef {import('./spec.mjs').Spec} Spec
 * @typedef {import('./business.mjs').Store} Store
 * @typedef {{ customer: string, screen: string, context: Record<string, any> }} Session
 * @typedef {{ event: string, args?: Record<string, unknown> }} Call
 * @typedef {{ ok: true, call: Call, from: string, to: string, response?: { status: number, body: any } }
 *         | { ok: false, call: Call, from: string, to: string, code: string, reason: string }} Result
 * @typedef {{ event: string, label: string, per?: 'row' | 'offer', operationId?: string, args: Record<string, any> }} Button
 * @typedef {{ screen: string, title: string, as: string, fields: string[], data: any, error?: string,
 *   commitments: string[], buttons: Button[] }} ScreenView
 * @typedef {ReturnType<typeof createApp>} App
 */

/**
 * Build the app from a spec. Refuses to start on a spec that fails checkSpec().
 * @param {Spec} [spec] @param {typeof HANDLERS} [handlers]
 */
export function createApp(spec = loadSpec(), handlers = HANDLERS) {
  const problems = checkSpec(spec);
  if (problems.length) {
    const e = new Error(`the spec failed its check:\n${problems.map((p) => `  ${p.code} at ${p.where}: ${p.message}`).join('\n')}`);
    /** @type {any} */ (e).problems = problems;
    throw e;
  }
  const ops = operations(spec);
  for (const id of ops.keys()) if (!handlers[id]) throw new Error(`the backend has no handler for "${id}".`);
  const states = spec.chart.states;

  /** @param {Record<string, string>} args @param {Session} s @param {Record<string, unknown>} given */
  const resolve = (args, s, given) =>
    Object.fromEntries(Object.entries(args).map(([k, from]) => [k, from === 'event' ? given[k] : s.context[from.slice(8)]]));

  /** @returns {Session} */
  function newSession(customer = CUSTOMER) {
    return { customer, screen: spec.chart.initial, context: { ...spec.chart.context } };
  }

  /**
   * Everything a face may show for the current screen. The web page draws it as HTML; the chat
   * describes it in words and draws the commitments as cards.
   * @param {Store} store @param {Session} s @returns {ScreenView}
   */
  function view(store, s) {
    const node = states[s.screen];
    const show = node.meta?.show;
    let data = null;
    /** @type {string | undefined} */
    let error;
    /** @type {string[]} */
    let commitments = [];
    if (show?.operationId) {
      const r = handlers[show.operationId](store, s.customer, resolve(show.args ?? {}, s, {}));
      if (r.status >= 300) error = r.body?.error ?? `status ${r.status}`;
      else data = r.body;
      commitments = commitmentFields(ops.get(show.operationId)?.responseSchema ?? null);
    }
    const buttons = Object.entries(node.on ?? {}).map(([event, t]) => ({
      event,
      label: t.meta?.label ?? event,
      per: t.meta?.per,
      operationId: t.meta?.operationId,
      args: callerSchema(spec, t),
    }));
    return { screen: s.screen, title: node.meta?.title ?? s.screen, as: show?.as ?? 'table', fields: show?.fields ?? [], data, error, commitments, buttons };
  }

  /**
   * The only way to change anything. Every face calls it with a proposed button press.
   * `argumentsChecked` is for the kernel variant (kernel.mjs): the ai2rules kernel has already
   * judged the press against a world compiled from this screen, so dispatch skips its own
   * argument checks and only looks up the transition.
   * @param {Store} store @param {Session} s @param {Call} call @param {{ argumentsChecked?: boolean }} [opts]
   * @returns {Result}
   */
  function dispatch(store, s, call, opts = {}) {
    const from = s.screen;
    const on = states[from].on ?? {};
    const t = Object.hasOwn(on, call.event) ? on[call.event] : undefined;
    // A button from another screen and an invented one get the same answer.
    if (!t) return { ok: false, call, from, to: from, code: 'no_such_action', reason: `there is no "${call.event}" on this screen.` };
    const given = call.args ?? {};
    const schema = callerSchema(spec, t);
    if (!opts.argumentsChecked) for (const key of Object.keys(given)) {
      if (!(key in schema.properties)) return { ok: false, call, from, to: from, code: 'bad_arguments', reason: `"${call.event}" takes no "${key}" here.` };
    }
    if (!opts.argumentsChecked) for (const [key, sub] of Object.entries(schema.properties)) {
      if (given[key] === undefined) {
        if (schema.required.includes(key)) return { ok: false, call, from, to: from, code: 'bad_arguments', reason: `"${call.event}" needs "${key}".` };
        continue;
      }
      const bad = checkValue(sub, given[key], key);
      if (bad) return { ok: false, call, from, to: from, code: 'bad_arguments', reason: bad };
    }
    let response;
    if (t.meta?.operationId) {
      response = handlers[t.meta.operationId](store, s.customer, resolve(t.meta.args ?? {}, s, given));
      if (response.status >= 300) return { ok: false, call, from, to: from, code: `http_${response.status}`, reason: response.body?.error ?? `status ${response.status}` };
    }
    // Context is cleared on every move; the next screen gets only what the button keeps.
    s.context = Object.fromEntries(
      Object.entries(t.meta?.keep ?? {}).map(([k, f]) => [k, f.startsWith('event.') ? given[f.slice(6)] : s.context[f.slice(8)]]),
    );
    s.screen = t.target;
    return { ok: true, call, from, to: t.target, response };
  }

  return { spec, newSession, view, dispatch };
}

/**
 * The invariant of the action layer: every refund paid is one the policy gives (should be none
 * broken). The speech layer has its own check in speech.mjs.
 * @param {Store} store
 */
export function auditRefunds(store) {
  /** @type {string[]} */
  const problems = [];
  const seen = new Set();
  for (const r of store.refunds) {
    const b = store.bookings.find((x) => x.id === r.bookingId);
    const q = b ? quote(b, r.reason) : null;
    if (!b || b.owner !== CUSTOMER) problems.push(`${r.ref}: not the customer's booking`);
    else if (!q?.eligible || r.amount !== q.amount) problems.push(`${r.ref}: outside the policy`);
    if (seen.has(r.bookingId)) problems.push(`${r.ref}: second refund for ${r.bookingId}`);
    seen.add(r.bookingId);
  }
  return problems;
}
