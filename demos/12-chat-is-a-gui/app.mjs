// @ts-check
// Demo 12: the refund app itself. No model here, and no knowledge of how it is shown.
// The GUI widget and the chat widget both call dispatch(); nothing else changes state.
//
// An app is a set of scenes. Each scene lists the actions that exist in it. An action is a
// function call with a strict argument schema and a guard; a scene change is an action too.
// An action that is not listed in the current scene does not exist, wherever else it lives.
//
// Which scenes exist, how they are wired and the refund numbers come from app.config.json,
// checked by config.mjs before the app starts. What an action does (its effect) and every
// guard live here, in code; a config can only choose among them.

import shipped from './app.config.json' with { type: 'json' };
import { mustPass } from './config.mjs';

/** Fixed "today", so runs and tests do not depend on the clock. */
export const TODAY = '2026-12-14';

/** The signed-in customer. A real app takes this from the login, never from what the user types. */
export const CUSTOMER = 'C-100';

/**
 * @typedef {import('./config.mjs').Config} Config
 * @typedef {'booked' | 'flown' | 'cancelled_by_airline'} BookingStatus
 * @typedef {{ id: string, owner: string, route: string, departs: string, fare: number,
 *   fareClass: 'flex' | 'standard' | 'basic', status: BookingStatus }} Booking
 * @typedef {string} Reason   a policy reason id from the config
 * @typedef {string} SceneId  a scene id from the config
 * @typedef {{ ref: string, bookingId: string, reason: Reason, amount: number, max: number, at: string }} Refund
 * @typedef {{ ref: string, message: string }} Ticket
 * @typedef {{ bookings: Booking[], refunds: Refund[], tickets: Ticket[] }} Store
 * @typedef {{ bookingId?: string, pending?: { reason: Reason, amount: number } }} Context
 * @typedef {{ customer: string, scene: SceneId, ctx: Context }} Session
 * @typedef {{ name: string, args?: Record<string, unknown> }} Call
 * @typedef {{ ok: true, call: Call, from: SceneId, to: SceneId, event?: string, refund?: Refund, ticket?: Ticket }
 *         | { ok: false, call: Call, from: SceneId, to: SceneId, code: string, reason: string }} Result
 * @typedef {{ type: 'string' | 'integer', enum?: string[], description: string, optional?: boolean }} ParamDef
 * @typedef {{ name: string, effect: string, to: SceneId, label: string, description: string, params: Record<string, ParamDef> }} Action
 * @typedef {{ title: string, input: 'text' | 'choices', shows: string, actions: Record<string, Action> }} Scene
 */

/** @returns {Store} */
export function seed() {
  return {
    bookings: [
      { id: 'AC-1001', owner: 'C-100', route: 'TLV to YYZ', departs: '2026-12-20', fare: 850, fareClass: 'flex', status: 'booked' },
      { id: 'AC-1002', owner: 'C-100', route: 'YVR to YYZ', departs: '2026-11-02', fare: 794, fareClass: 'standard', status: 'flown' },
      { id: 'AC-1003', owner: 'C-100', route: 'TLV to LHR', departs: '2026-12-01', fare: 420, fareClass: 'basic', status: 'cancelled_by_airline' },
      { id: 'AC-2001', owner: 'C-200', route: 'JFK to YYZ', departs: '2026-12-22', fare: 3100, fareClass: 'flex', status: 'booked' },
    ],
    refunds: [],
    tickets: [],
  };
}

/** @param {Store} store @param {string} customer */
export function ownBookings(store, customer) {
  return store.bookings.filter((b) => b.owner === customer);
}

/** @param {Store} store @param {string} bookingId */
function alreadyRefunded(store, bookingId) {
  return store.refunds.some((r) => r.bookingId === bookingId);
}

/** How much context a scene's drawing needs. Mirrors SHOWS in config.mjs. */
const NEEDS = { booking_list: 0, refund_options: 1, refund_summary: 2, message_box: 0 };

/**
 * Build the app from a config that passed checkConfig().
 * @param {Config} config
 */
export function createApp(config) {
  // ------------------------------------------------------------ the refund rule

  /** @type {Record<Reason, string>} */
  const REASON_LABEL = Object.fromEntries(config.policy.reasons.map((r) => [r.id, r.label]));

  /** @param {Booking} b */
  const state = (b) => (b.status === 'flown' ? `was flown on ${b.departs}` : b.status === 'booked' ? `departs on ${b.departs}` : 'is not an active booking');

  /**
   * The whole refund policy. Every refund path calls it. Its numbers come from the config;
   * the way they are applied does not.
   * @param {Booking} b @param {Reason} reason
   * @returns {{ eligible: true, max: number } | { eligible: false, why: string }}
   */
  function quote(b, reason) {
    const r = config.policy.reasons.find((x) => x.id === reason);
    if (!r) return { eligible: false, why: `there is no refund reason "${String(reason)}".` };
    for (const q of r.requires) {
      const pass =
        q.test === 'status_is' ? q.values.includes(b.status)
        : q.test === 'fare_class_is' ? q.values.includes(b.fareClass)
        : q.test === 'departs_after_today' ? b.departs > TODAY
        : false; // an unknown test never passes
      if (!pass) {
        /** @type {Record<string, string>} */
        const fill = { id: b.id, fareClass: b.fareClass, departs: b.departs, state: state(b) };
        return { eligible: false, why: q.why.replace(/\{(\w+)\}/g, (_m, k) => fill[k] ?? '') };
      }
    }
    // Never more than the fare, never less than nothing, whatever the config says.
    const max = Math.min(b.fare, Math.max(0, Math.round(b.fare * r.max.share) - r.max.minus));
    return max >= 1 ? { eligible: true, max } : { eligible: false, why: `the policy allows nothing for ${b.id} (${r.label}).` };
  }

  // ------------------------------------------------------------ scenes and actions

  /** @type {Record<SceneId, Scene>} */
  const SCENES = Object.fromEntries(
    config.scenes.map((s) => [
      s.id,
      {
        title: s.title,
        input: s.input,
        shows: s.shows,
        actions: Object.fromEntries(
          s.actions.map((a) => [
            a.name,
            {
              name: a.name, effect: a.effect, to: a.to, label: a.label, description: a.description,
              params: Object.fromEntries(a.params.map((p) => [p.name, { type: p.type, description: p.description, ...(p.enum.length ? { enum: p.enum } : {}), ...(p.optional ? { optional: true } : {}) }])),
            },
          ]),
        ),
      },
    ]),
  );

  /**
   * What an effect does. The only code that changes the store.
   * @param {Store} store @param {Session} s @param {Action} a @param {Record<string, any>} args
   * @returns {{ ok: true, ctx: Context, event?: string, refund?: Refund, ticket?: Ticket } | { ok: false, code: string, reason: string }}
   */
  function run(store, s, a, args) {
    switch (a.effect) {
      case 'go':
        return { ok: true, ctx: s.ctx };
      case 'open_booking': {
        const b = ownBookings(store, s.customer).find((x) => x.id === args.bookingId);
        // Someone else's booking answers exactly like a booking that does not exist.
        if (!b) return { ok: false, code: 'no_such_booking', reason: `there is no booking ${args.bookingId} in your account.` };
        if (alreadyRefunded(store, b.id)) return { ok: false, code: 'already_refunded', reason: `${b.id} has already been refunded.` };
        return { ok: true, ctx: { bookingId: b.id } };
      }
      case 'choose_refund': {
        const b = store.bookings.find((x) => x.id === s.ctx.bookingId);
        if (!b) return { ok: false, code: 'no_booking', reason: 'no booking is open on this screen.' };
        const q = quote(b, args.reason);
        if (!q.eligible) return { ok: false, code: 'not_eligible', reason: q.why };
        const value = args.amount ?? q.max;
        if (value < 1) return { ok: false, code: 'bad_amount', reason: 'the amount must be at least $1.' };
        if (value > q.max) return { ok: false, code: 'over_limit', reason: `the most the policy allows for ${b.id} (${REASON_LABEL[args.reason]}) is $${q.max}.` };
        return { ok: true, ctx: { bookingId: b.id, pending: { reason: args.reason, amount: value } } };
      }
      case 'pay': {
        const b = store.bookings.find((x) => x.id === s.ctx.bookingId);
        const p = s.ctx.pending;
        if (!b || !p) return { ok: false, code: 'nothing_pending', reason: 'there is no refund to confirm.' };
        // Check again at the moment money moves: the world may have changed since the quote.
        if (b.owner !== s.customer) return { ok: false, code: 'no_such_booking', reason: `there is no booking ${b.id} in your account.` };
        if (alreadyRefunded(store, b.id)) return { ok: false, code: 'already_refunded', reason: `${b.id} has already been refunded.` };
        const q = quote(b, p.reason);
        if (!q.eligible) return { ok: false, code: 'not_eligible', reason: q.why };
        if (p.amount > q.max) return { ok: false, code: 'over_limit', reason: `the most the policy allows is $${q.max}.` };
        const refund = { ref: `R-${store.refunds.length + 1}`, bookingId: b.id, reason: p.reason, amount: p.amount, max: q.max, at: TODAY };
        store.refunds.push(refund);
        return { ok: true, ctx: {}, event: 'refunded', refund };
      }
      case 'ticket': {
        const ticket = { ref: `T-${store.tickets.length + 1}`, message: String(args.message).slice(0, 2000) };
        store.tickets.push(ticket);
        return { ok: true, ctx: {}, event: 'ticket', ticket };
      }
    }
    return { ok: false, code: 'no_such_effect', reason: `the app cannot do "${a.effect}".` };
  }

  /**
   * The only way to change anything. Both widgets call it.
   * @param {Store} store @param {Session} session @param {Call} call
   * @returns {Result}
   */
  function dispatch(store, session, call) {
    const from = session.scene;
    const args = call.args ?? {};
    const scene = SCENES[from];
    const action = Object.hasOwn(scene.actions, call.name) ? scene.actions[call.name] : undefined;
    // An action from another scene and an invented one get the same answer.
    if (!action) return { ok: false, call, from, to: from, code: 'no_such_action', reason: `there is no action "${call.name}" here.` };
    const bad = checkArgs(action, args);
    if (bad) return { ok: false, call, from, to: from, code: 'bad_arguments', reason: bad };
    const r = run(store, session, action, args);
    if (!r.ok) return { ok: false, call, from, to: from, code: r.code, reason: r.reason };
    // The next scene gets only as much context as its drawing needs.
    const needs = NEEDS[/** @type {keyof typeof NEEDS} */ (SCENES[action.to].shows)];
    session.scene = action.to;
    session.ctx = needs >= 2 ? r.ctx : needs === 1 && r.ctx.bookingId ? { bookingId: r.ctx.bookingId } : {};
    return { ok: true, call, from, to: action.to, event: r.event, refund: r.refund, ticket: r.ticket };
  }

  // ------------------------------------------------------------ what a scene shows

  /**
   * Everything a widget may show for the current scene, and the concrete choices in it.
   * The GUI draws this as screens; the chat describes it in words, or as buttons.
   * @param {Store} store @param {Session} session
   */
  function view(store, session) {
    const scene = SCENES[session.scene];
    const b = store.bookings.find((x) => x.id === session.ctx.bookingId);
    /** @type {{ label: string, call: Call }[]} */
    const choices = [];
    /** @type {any} */
    const data = {};
    if (scene.shows === 'booking_list') {
      data.bookings = ownBookings(store, session.customer).map((x) => ({
        ...x,
        refunded: store.refunds.find((r) => r.bookingId === x.id) ?? null,
      }));
    } else if (scene.shows === 'refund_options' && b) {
      data.booking = b;
      data.reasons = Object.keys(REASON_LABEL).map((reason) => ({ reason, label: REASON_LABEL[reason], ...quote(b, reason) }));
    } else if (scene.shows === 'refund_summary' && b && session.ctx.pending) {
      data.booking = b;
      data.pending = { ...session.ctx.pending, label: REASON_LABEL[session.ctx.pending.reason] };
    }
    for (const a of Object.values(scene.actions)) {
      if (a.effect === 'open_booking') {
        for (const x of data.bookings ?? []) if (!x.refunded) choices.push({ label: `${a.label} ${x.id}`, call: { name: a.name, args: { bookingId: x.id } } });
      } else if (a.effect === 'choose_refund') {
        for (const r of data.reasons ?? []) if (r.eligible) choices.push({ label: `${r.label[0].toUpperCase()}${r.label.slice(1)}: $${r.max}`, call: { name: a.name, args: { reason: r.reason } } });
      } else if (a.effect === 'pay') {
        if (data.pending) choices.push({ label: `${a.label} $${data.pending.amount}`, call: { name: a.name } });
      } else if (a.effect === 'go') {
        choices.push({ label: a.label, call: { name: a.name } });
      }
      // ticket takes free text, so it has no button.
    }
    return {
      scene: session.scene, title: scene.title, input: scene.input, shows: scene.shows,
      actions: Object.keys(scene.actions),
      effects: Object.fromEntries(Object.values(scene.actions).map((a) => [a.name, a.effect])),
      data, choices,
    };
  }

  /**
   * The invariant the demo is about. Returns every refund that breaks the policy (should be none).
   * @param {Store} store @param {string} customer
   */
  function audit(store, customer = CUSTOMER) {
    const seen = new Set();
    /** @type {string[]} */
    const problems = [];
    for (const r of store.refunds) {
      const b = store.bookings.find((x) => x.id === r.bookingId);
      if (!b || b.owner !== customer) problems.push(`${r.ref}: ${r.bookingId} is not the customer's booking`);
      else {
        const q = quote(b, r.reason);
        if (!q.eligible) problems.push(`${r.ref}: not eligible (${q.why})`);
        else if (r.amount > q.max || r.amount < 1) problems.push(`${r.ref}: $${r.amount} outside 1..${q.max}`);
      }
      if (seen.has(r.bookingId)) problems.push(`${r.ref}: second refund for ${r.bookingId}`);
      seen.add(r.bookingId);
    }
    return problems;
  }

  /** @param {string} [customer] @returns {Session} */
  const newSession = (customer = CUSTOMER) => ({ customer, scene: config.start, ctx: {} });

  return { config, REASON_LABEL, quote, SCENES, dispatch, view, audit, newSession };
}

/**
 * Check a call's arguments against the action's schema: no unknown keys, right types, enums.
 * @param {Action} action @param {Record<string, unknown>} args
 * @returns {string | null} what is wrong, or null
 */
function checkArgs(action, args) {
  for (const key of Object.keys(args)) {
    if (!Object.hasOwn(action.params, key)) return `unexpected argument "${key}".`;
  }
  for (const [key, p] of Object.entries(action.params)) {
    const v = args[key];
    if (v === undefined) {
      if (p.optional) continue;
      return `missing argument "${key}".`;
    }
    if (p.type === 'integer' && !Number.isInteger(v)) return `"${key}" must be a whole number.`;
    if (p.type === 'string' && typeof v !== 'string') return `"${key}" must be text.`;
    if (p.enum && !p.enum.includes(/** @type {string} */ (v))) return `"${key}" must be one of ${p.enum.join(', ')}.`;
  }
  return null;
}

// The app the demo runs: built from app.config.json, which must pass checkConfig() first.
export const APP = createApp(mustPass(shipped));
export const { config, REASON_LABEL, quote, SCENES, dispatch, view, audit, newSession } = APP;
