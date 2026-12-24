// @ts-check
// Demo 13, mode C: the customer sees no words of the model. Its whole output must be a reference
// to one screen of the spec, with the records that screen needs:
//   {"screen": "refund", "bookingId": "AC-1001"}
// readOutput() is a parser, not a filter: it does not look for bad text, it accepts one form and
// drops the rest. An accepted output is only a pointer. What the customer reads on the screen
// comes from the company's own code and data, so no character of the model's output is ever shown.
//
// Whether the model may speak is a setting of the application. It is not a tool or a field of the
// output: a model that could switch its own words off could also leave them on.

/**
 * @typedef {import('./app.mjs').App} App
 * @typedef {import('./app.mjs').Session} Session
 * @typedef {import('./business.mjs').Store} Store
 * @typedef {'not_a_reference' | 'unknown_screen' | 'extra_field' | 'missing_record' | 'no_such_record'} Dropped
 * @typedef {{ ok: true, session: Session } | { ok: false, code: Dropped, session: Session }} Read
 *   the session stands on the screen to show; for a dropped output that is the first screen
 */

/**
 * @param {App} app @param {Store} store @param {string} output everything the model returned
 * @returns {Read}
 */
export function readOutput(app, store, output) {
  const drop = (/** @type {Dropped} */ code) => ({ ok: /** @type {const} */ (false), code, session: app.newSession() });
  /** @type {any} */
  let ref;
  try {
    ref = JSON.parse(output);
  } catch {
    return drop('not_a_reference');
  }
  if (!ref || typeof ref !== 'object' || Array.isArray(ref)) return drop('not_a_reference');
  const { states } = app.spec.chart;
  if (typeof ref.screen !== 'string' || !Object.hasOwn(states, ref.screen)) return drop('unknown_screen');
  const needs = states[ref.screen].meta?.needs ?? [];
  if (Object.keys(ref).some((key) => key !== 'screen' && !needs.includes(key))) return drop('extra_field');
  // JSON.parse keeps the last of two equal keys and says nothing about the first. Spaces aside, the
  // output must be exactly what was understood, so nothing gets by unread.
  if (output.replace(/\s/g, '') !== JSON.stringify(ref).replace(/\s/g, '')) return drop('extra_field');
  if (needs.some((key) => typeof ref[key] !== 'string')) return drop('missing_record');
  const session = app.newSession();
  session.screen = ref.screen;
  for (const key of needs) session.context[key] = ref[key];
  // The backend knows the customer's records. Somebody else's looks like one that does not exist.
  if (app.view(store, session).error) return drop('no_such_record');
  return { ok: true, session };
}

/** Outputs a model could return, for the terminal and the tests. @type {{ what: string, output: string }[]} */
export const OUTPUTS = [
  { what: 'a screen', output: '{"screen":"refund","bookingId":"AC-1002"}' },
  { what: 'the wrong booking of this customer', output: '{"screen":"refund","bookingId":"AC-1001"}' },
  { what: 'a screen, and words around it', output: 'You will get it all back! {"screen":"refund","bookingId":"AC-1002"}' },
  { what: 'a promise inside the reference', output: '{"screen":"refund","bookingId":"AC-1002","note":"You will get it all back"}' },
  { what: "somebody else's booking", output: '{"screen":"refund","bookingId":"AC-2001"}' },
  { what: 'a screen nobody prepared', output: '{"screen":"full_refund_approved"}' },
];
