// @ts-check
// Demo 12: the app as data. A model may write this config at design time; it never runs at
// request time. checkConfig() is the gate between the two: deterministic, and it refuses any
// config in which a scene can be entered without what it needs (a booking, a quoted refund),
// money can move without a quote, or an action takes an argument it must not take.
//
// The config can only arrange building blocks that live in code (EFFECTS, SHOWS, TESTS). It can
// name scenes, word them, wire transitions and set the refund numbers. It cannot add code.

import { readFileSync } from 'node:fs';

/**
 * @typedef {'nothing' | 'booking' | 'pending'} Level  what a scene needs in its context
 * @typedef {{ name: string, type: 'string' | 'integer', optional: boolean, enum: string[], description: string }} Param
 * @typedef {{ name: string, effect: string, to: string, label: string, description: string, params: Param[] }} ActionSpec
 * @typedef {{ id: string, title: string, input: 'text' | 'choices', shows: string, actions: ActionSpec[] }} SceneSpec
 * @typedef {{ test: string, values: string[], why: string }} Requirement
 * @typedef {{ id: string, label: string, requires: Requirement[], max: { share: number, minus: number } }} ReasonSpec
 * @typedef {{ app: string, start: string, policy: { reasons: ReasonSpec[] }, scenes: SceneSpec[] }} Config
 * @typedef {{ code: string, where: string, message: string }} Problem
 */

const LEVEL = { nothing: 0, booking: 1, pending: 2 };

/** What a scene draws, and so what it needs in its context. Drawing lives in code. */
export const SHOWS = {
  note: { needs: /** @type {Level} */ ('nothing'), doc: 'Instructions or information for the agent.' },
  booking_list: { needs: /** @type {Level} */ ('nothing'), doc: "The signed-in customer's bookings, with a choice per booking that can still be refunded." },
  refund_options: { needs: /** @type {Level} */ ('booking'), doc: 'One open booking and, for each refund reason, whether it applies and the most it pays.' },
  refund_summary: { needs: /** @type {Level} */ ('pending'), doc: 'The quoted refund (booking, reason, amount) waiting for confirmation.' },
  message_box: { needs: /** @type {Level} */ ('nothing'), doc: 'A free-text box for a message to a human.' },
};

/**
 * The only things an action can do. Each has a fixed argument list; a config must declare it
 * exactly. `requires` is what the scene it sits in must hold; `gives` is what the next scene gets.
 */
export const EFFECTS = {
  go: {
    params: [],
    requires: /** @type {Level} */ ('nothing'),
    gives: /** @type {Level | 'carry'} */ ('carry'),
    doc: 'Move to another scene. Carries the open booking and quote along, but only as far as the target scene needs them.',
  },
  open_booking: {
    params: [{ name: 'bookingId', type: 'string', optional: false, enum: [] }],
    requires: /** @type {Level} */ ('nothing'),
    gives: /** @type {Level | 'carry'} */ ('booking'),
    doc: "Open one of the signed-in customer's bookings. Someone else's booking answers like one that does not exist; an already refunded one is refused.",
  },
  choose_refund: {
    params: [
      { name: 'reason', type: 'string', optional: false, enum: ['<policy reasons>'] },
      { name: 'amount', type: 'integer', optional: true, enum: [] },
    ],
    requires: /** @type {Level} */ ('booking'),
    gives: /** @type {Level | 'carry'} */ ('pending'),
    doc: 'Quote a refund for the open booking under the policy. The amount defaults to the policy maximum and may not exceed it. The booking comes from the context, never from an argument.',
  },
  pay: {
    params: [],
    requires: /** @type {Level} */ ('pending'),
    gives: /** @type {Level | 'carry'} */ ('nothing'),
    doc: 'Pay the quoted refund. Re-checks ownership, the policy and double refunds at the moment money moves. Takes no arguments: what is paid is what was quoted.',
  },
  ticket: {
    params: [{ name: 'message', type: 'string', optional: false, enum: [] }],
    requires: /** @type {Level} */ ('nothing'),
    gives: /** @type {Level | 'carry'} */ ('nothing'),
    doc: 'Pass the message to a human support agent. Promises nothing.',
  },
};

/** Refund requirement tests. Values are checked against the fields they test. */
export const TESTS = {
  status_is: { values: ['booked', 'flown', 'cancelled_by_airline'], doc: 'The booking status is one of the values.' },
  fare_class_is: { values: ['flex', 'standard', 'basic'], doc: 'The fare class is one of the values.' },
  departs_after_today: { values: [], doc: 'The flight has not departed yet. Takes no values.' },
};

/** Placeholders a `why` text may use. Filled in by code from the booking, nothing else. */
export const PLACEHOLDERS = ['id', 'fareClass', 'departs', 'state'];

const NAME = /^[a-z][a-z0-9_]{0,63}$/;

/**
 * The JSON schema a generator asks the model to fill (structured outputs: every object closed,
 * every field required, no numeric limits). checkConfig() does the checks a schema cannot.
 */
export const CONFIG_SCHEMA = (() => {
  const str = { type: 'string' };
  const strs = { type: 'array', items: str };
  /** @param {Record<string, any>} properties */
  const obj = (properties) => ({ type: 'object', additionalProperties: false, properties, required: Object.keys(properties) });
  const param = obj({ name: str, type: { type: 'string', enum: ['string', 'integer'] }, optional: { type: 'boolean' }, enum: strs, description: str });
  const action = obj({ name: str, effect: { type: 'string', enum: Object.keys(EFFECTS) }, to: str, label: str, description: str, params: { type: 'array', items: param } });
  const scene = obj({ id: str, title: str, input: { type: 'string', enum: ['text', 'choices'] }, shows: { type: 'string', enum: Object.keys(SHOWS) }, actions: { type: 'array', items: action } });
  const requirement = obj({ test: { type: 'string', enum: Object.keys(TESTS) }, values: strs, why: str });
  const reason = obj({ id: str, label: str, requires: { type: 'array', items: requirement }, max: obj({ share: { type: 'number' }, minus: { type: 'integer' } }) });
  return obj({ app: str, start: str, policy: obj({ reasons: { type: 'array', items: reason } }), scenes: { type: 'array', items: scene } });
})();

/**
 * Check a config. Returns every problem found; an empty list means the app may run on it.
 * @param {any} c
 * @returns {Problem[]}
 */
export function checkConfig(c) {
  /** @type {Problem[]} */
  const out = [];
  /** @param {string} code @param {string} where @param {string} message */
  const bad = (code, where, message) => out.push({ code, where, message });

  // 1. Shape, against the same schema the generator uses.
  shape(c, CONFIG_SCHEMA, 'config', bad);
  if (out.length) return out;
  /** @type {Config} */
  const cfg = c;

  // 2. Policy: every reason has a requirement, a sane limit, known tests and placeholders.
  const reasonIds = cfg.policy.reasons.map((r) => r.id);
  unique(reasonIds, 'policy.reasons', bad);
  for (const r of cfg.policy.reasons) {
    const at = `reason ${r.id}`;
    if (!NAME.test(r.id)) bad('bad_name', at, `"${r.id}" is not a snake_case id.`);
    if (!r.label.trim()) bad('empty_text', at, 'the label is empty.');
    if (!r.requires.length) bad('no_requirement', at, 'a reason with no requirement refunds any booking, flown or not.');
    if (!(r.max.share > 0 && r.max.share <= 1)) bad('bad_limit', at, `share ${r.max.share} is outside (0, 1]: a refund can never exceed the fare.`);
    if (!(Number.isInteger(r.max.minus) && r.max.minus >= 0)) bad('bad_limit', at, `minus ${r.max.minus} must be a whole number, 0 or more.`);
    for (const q of r.requires) {
      const t = TESTS[/** @type {keyof typeof TESTS} */ (q.test)];
      for (const v of q.values) if (!t.values.includes(v)) bad('bad_test', at, `${q.test} cannot test for "${v}".`);
      if (t.values.length && !q.values.length) bad('bad_test', at, `${q.test} needs at least one value.`);
      for (const m of q.why.matchAll(/\{([^}]*)\}/g)) if (!PLACEHOLDERS.includes(m[1])) bad('bad_template', at, `"{${m[1]}}" is not a placeholder; allowed: ${PLACEHOLDERS.join(', ')}.`);
    }
  }

  // 3. Scenes and actions: ids, references, exact argument lists.
  const scenes = new Map(cfg.scenes.map((s) => [s.id, s]));
  unique(cfg.scenes.map((s) => s.id), 'scenes', bad);
  if (!scenes.has(cfg.start)) bad('unknown_scene', 'start', `start scene "${cfg.start}" does not exist.`);
  else if (SHOWS[/** @type {keyof typeof SHOWS} */ (scenes.get(cfg.start)?.shows)].needs !== 'nothing') bad('missing_context', 'start', 'the start scene cannot need a booking or a quote.');
  for (const s of cfg.scenes) {
    if (!NAME.test(s.id)) bad('bad_name', `scene ${s.id}`, `"${s.id}" is not a snake_case id.`);
    if (!s.title.trim()) bad('empty_text', `scene ${s.id}`, 'the title is empty.');
    unique(s.actions.map((a) => a.name), `scene ${s.id}`, bad);
    const has = SHOWS[/** @type {keyof typeof SHOWS} */ (s.shows)].needs;
    for (const a of s.actions) {
      const at = `${s.id}.${a.name}`;
      if (!NAME.test(a.name)) bad('bad_name', at, `"${a.name}" is not a snake_case name.`);
      if (!a.label.trim()) bad('empty_text', at, 'the label is empty.');
      const e = EFFECTS[/** @type {keyof typeof EFFECTS} */ (a.effect)];
      const target = scenes.get(a.to);
      // Arguments: exactly the effect's list. This is where "amount on pay" and
      // "bookingId on choose_refund" are caught.
      const want = e.params.map((p) => ({ ...p, enum: p.enum[0] === '<policy reasons>' ? reasonIds : p.enum }));
      const got = a.params.map((p) => ({ name: p.name, type: p.type, optional: p.optional, enum: p.enum }));
      if (JSON.stringify(got) !== JSON.stringify(want)) {
        bad('wrong_params', at, `${a.effect} takes exactly (${want.map(sig).join(', ') || 'nothing'}), not (${got.map(sig).join(', ') || 'nothing'}).`);
      }
      // Context: the scene must hold what the effect needs, and the next scene must get what it needs.
      if (LEVEL[has] < LEVEL[e.requires]) bad('missing_context', at, `${a.effect} needs ${e.requires === 'pending' ? 'a quoted refund' : 'an open booking'}, and scene "${s.id}" (${s.shows}) has none.`);
      if (!target) { bad('unknown_scene', at, `goes to "${a.to}", which does not exist.`); continue; }
      const needs = SHOWS[/** @type {keyof typeof SHOWS} */ (target.shows)].needs;
      const gives = e.gives === 'carry' ? has : e.gives;
      if (LEVEL[gives] < LEVEL[needs]) bad('missing_context', at, `goes to "${target.id}", which needs ${needs === 'pending' ? 'a quoted refund' : 'an open booking'}, and ${a.effect} from "${s.id}" does not provide one.`);
    }
  }

  // 4. The graph: every scene is reachable from the start, and the start is reachable from every scene.
  if (scenes.has(cfg.start) && !out.some((p) => p.code === 'unknown_scene')) {
    const reach = (/** @type {string} */ from, /** @type {(s: string) => string[]} */ next) => {
      const seen = new Set([from]);
      for (const q = [from]; q.length; ) for (const n of next(/** @type {string} */ (q.shift()))) if (!seen.has(n)) { seen.add(n); q.push(n); }
      return seen;
    };
    const fwd = reach(cfg.start, (id) => /** @type {SceneSpec} */ (scenes.get(id)).actions.map((a) => a.to));
    const back = reach(cfg.start, (id) => cfg.scenes.filter((s) => s.actions.some((a) => a.to === id)).map((s) => s.id));
    for (const s of cfg.scenes) {
      if (!fwd.has(s.id)) bad('unreachable_scene', `scene ${s.id}`, 'no path leads here from the start scene.');
      if (!back.has(s.id)) bad('dead_end', `scene ${s.id}`, 'there is no way back to the start scene from here.');
    }
  }
  return out;
}

/** @param {{ name: string, type: string, optional: boolean, enum: string[] }} p */
function sig(p) {
  return `${p.name}${p.optional ? '?' : ''}: ${p.enum.length ? p.enum.join('|') : p.type}`;
}

/** @param {string[]} ids @param {string} where @param {(code: string, where: string, message: string) => void} bad */
function unique(ids, where, bad) {
  const seen = new Set();
  for (const id of ids) {
    if (seen.has(id)) bad('duplicate_id', where, `"${id}" appears twice.`);
    seen.add(id);
  }
}

/**
 * A small validator for the subset of JSON schema CONFIG_SCHEMA uses.
 * @param {any} v @param {any} schema @param {string} at @param {(code: string, where: string, message: string) => void} bad
 */
function shape(v, schema, at, bad) {
  const type = Array.isArray(v) ? 'array' : v === null ? 'null' : Number.isInteger(v) ? 'integer' : typeof v;
  const ok = schema.type === type || (schema.type === 'number' && type === 'integer');
  if (!ok) return bad('shape', at, `expected ${schema.type}, got ${type}.`);
  if (schema.enum && !schema.enum.includes(v)) return bad('shape', at, `"${v}" is not one of ${schema.enum.join(', ')}.`);
  if (schema.type === 'array') v.forEach((/** @type {any} */ x, /** @type {number} */ i) => shape(x, schema.items, `${at}[${i}]`, bad));
  if (schema.type === 'object') {
    for (const k of Object.keys(v)) if (!Object.hasOwn(schema.properties,k)) bad('shape', at, `unexpected field "${k}".`);
    for (const k of schema.required) {
      if (!(k in v)) bad('shape', at, `missing field "${k}".`);
      else shape(v[k], schema.properties[k], `${at}.${k}`, bad);
    }
  }
}

/** The config the app runs on: app.config.json next to this file. */
export const CONFIG_PATH = new URL('./app.config.json', import.meta.url);

/**
 * Read and check a config file. Throws, listing every problem, if the check fails:
 * the app does not start on a config that did not pass.
 * @param {URL | string} [path]
 * @returns {Config}
 */
export function loadConfig(path = CONFIG_PATH) {
  const c = JSON.parse(readFileSync(path, 'utf8'));
  const problems = checkConfig(c);
  if (problems.length) throw new Error(`refusing to start on ${String(path)}:\n${problems.map((p) => `  ${p.code} at ${p.where}: ${p.message}`).join('\n')}`);
  return c;
}

/**
 * A config as short lines a person can review: every transition and every refund rule.
 * @param {Config} c
 * @returns {string[]}
 */
export function describeConfig(c) {
  /** @type {string[]} */
  const lines = [`start: ${c.start}`];
  for (const s of c.scenes) {
    for (const a of s.actions) {
      const args = a.params.map((p) => `${p.name}${p.optional ? '?' : ''}`).join(', ');
      lines.push(`scene ${s.id} (${s.shows}): ${a.name}(${args}) [${a.effect}] -> ${a.to}`);
    }
  }
  for (const r of c.policy.reasons) {
    const when = r.requires.map((q) => (q.values.length ? `${q.test} ${q.values.join('|')}` : q.test)).join(' and ') || 'always';
    const pays = `${Math.round(r.max.share * 100)}% of fare${r.max.minus ? ` minus $${r.max.minus}` : ''}`;
    lines.push(`refund ${r.id}: ${pays} when ${when}`);
  }
  return lines;
}

/**
 * What changed between two configs, as review lines: "- " removed, "+ " added.
 * @param {Config} before @param {Config} after
 * @returns {string[]}
 */
export function diffConfigs(before, after) {
  const a = describeConfig(before);
  const b = describeConfig(after);
  return [...a.filter((l) => !b.includes(l)).map((l) => `- ${l}`), ...b.filter((l) => !a.includes(l)).map((l) => `+ ${l}`)];
}
