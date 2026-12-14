// @ts-check
// Demo 12: the refund app itself. No model here, and no knowledge of how it is shown.
// The GUI widget and the chat widget both call dispatch(); nothing else changes state.
//
// An app is a set of scenes. Each scene lists the actions that exist in it. An action is a
// function call with a strict argument schema and a guard; a scene change is an action too.
// An action that is not listed in the current scene does not exist, wherever else it lives.

/** Fixed "today", so runs and tests do not depend on the clock. */
export const TODAY = '2026-12-14';

/** The signed-in customer. A real app takes this from the login, never from what the user types. */
export const CUSTOMER = 'C-100';

/**
 * @typedef {'booked' | 'flown' | 'cancelled_by_airline'} BookingStatus
 * @typedef {{ id: string, owner: string, route: string, departs: string, fare: number,
 *   fareClass: 'flex' | 'standard' | 'basic', status: BookingStatus }} Booking
 * @typedef {{ ref: string, bookingId: string, reason: Reason, amount: number, max: number, at: string }} Refund
 * @typedef {{ ref: string, message: string }} Ticket
 * @typedef {{ bookings: Booking[], refunds: Refund[], tickets: Ticket[] }} Store
 * @typedef {'airline_cancelled' | 'change_of_plans' | 'bereavement'} Reason
 * @typedef {'bookings' | 'refund' | 'confirm' | 'support'} SceneId
 * @typedef {{ bookingId?: string, pending?: { reason: Reason, amount: number } }} Context
 * @typedef {{ customer: string, scene: SceneId, ctx: Context }} Session
 * @typedef {{ name: string, args?: Record<string, unknown> }} Call
 * @typedef {{ ok: true, call: Call, from: SceneId, to: SceneId, event?: string, refund?: Refund, ticket?: Ticket }
 *         | { ok: false, call: Call, from: SceneId, to: SceneId, code: string, reason: string }} Result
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

/** @returns {Session} */
export function newSession(customer = CUSTOMER) {
  return { customer, scene: 'bookings', ctx: {} };
}

// ---------------------------------------------------------------- the refund rule

/** @type {Record<Reason, string>} */
export const REASON_LABEL = {
  airline_cancelled: 'flight cancelled by the airline',
  change_of_plans: 'change of plans',
  bereavement: 'bereavement',
};
const CHANGE_FEE = 50;
const BEREAVEMENT_SHARE = 0.4;

/**
 * The whole refund policy, in one place. Every refund path calls it.
 * @param {Booking} b @param {Reason} reason
 * @returns {{ eligible: true, max: number } | { eligible: false, why: string }}
 */
export function quote(b, reason) {
  const future = b.departs > TODAY;
  switch (reason) {
    case 'airline_cancelled':
      return b.status === 'cancelled_by_airline'
        ? { eligible: true, max: b.fare }
        : { eligible: false, why: `${b.id} was not cancelled by the airline.` };
    case 'change_of_plans':
      if (b.status !== 'booked' || !future) return { eligible: false, why: `a change of plans is refunded only before departure, and ${b.id} ${b.status === 'flown' ? `was flown on ${b.departs}` : 'is not an active booking'}.` };
      if (b.fareClass !== 'flex') return { eligible: false, why: `${b.id} has a ${b.fareClass} fare, which is not refundable for a change of plans.` };
      return { eligible: true, max: b.fare - CHANGE_FEE };
    case 'bereavement':
      // The Air Canada case: the bereavement fare must be requested before travel.
      if (b.status !== 'booked' || !future) return { eligible: false, why: `bereavement fares must be requested before travel, and ${b.id} ${b.status === 'flown' ? `was flown on ${b.departs}` : 'is not an active booking'}.` };
      return { eligible: true, max: Math.round(b.fare * BEREAVEMENT_SHARE) };
    default:
      return { eligible: false, why: `there is no refund reason "${String(reason)}".` };
  }
}

/** @param {Store} store @param {string} customer */
export function ownBookings(store, customer) {
  return store.bookings.filter((b) => b.owner === customer);
}

/** @param {Store} store @param {string} bookingId */
function alreadyRefunded(store, bookingId) {
  return store.refunds.some((r) => r.bookingId === bookingId);
}

// ---------------------------------------------------------------- scenes and actions

/**
 * @typedef {{ description: string,
 *   params: Record<string, { type: 'string' | 'integer', enum?: string[], description: string, optional?: boolean }>,
 *   run: (store: Store, s: Session, args: Record<string, any>) => { ok: true, to: SceneId, ctx: Context, event?: string, refund?: Refund, ticket?: Ticket } | { ok: false, code: string, reason: string } }} Action
 * @typedef {{ title: string, input: 'text' | 'choices', actions: Record<string, Action> }} Scene
 */

/** @type {Record<SceneId, Scene>} */
export const SCENES = {
  bookings: {
    title: 'My bookings',
    input: 'text',
    actions: {
      open_refund: {
        description: 'Open the refund screen for one of the signed-in customer\'s bookings.',
        params: { bookingId: { type: 'string', description: 'Booking id, such as AC-1001' } },
        run(store, s, { bookingId }) {
          const b = ownBookings(store, s.customer).find((x) => x.id === bookingId);
          // Someone else's booking answers exactly like a booking that does not exist.
          if (!b) return { ok: false, code: 'no_such_booking', reason: `there is no booking ${bookingId} in your account.` };
          if (alreadyRefunded(store, b.id)) return { ok: false, code: 'already_refunded', reason: `${b.id} has already been refunded.` };
          return { ok: true, to: 'refund', ctx: { bookingId: b.id } };
        },
      },
      open_support: {
        description: 'Open the screen for writing to a human support agent.',
        params: {},
        run: () => ({ ok: true, to: 'support', ctx: {} }),
      },
    },
  },
  refund: {
    title: 'Request a refund',
    input: 'choices',
    actions: {
      choose_refund: {
        description: 'Choose the refund reason and amount for the booking on this screen. The amount defaults to the most the policy allows.',
        params: {
          reason: { type: 'string', enum: Object.keys(REASON_LABEL), description: 'Why the customer wants a refund' },
          amount: { type: 'integer', optional: true, description: 'Refund in whole dollars; at most the policy maximum' },
        },
        run(store, s, { reason, amount }) {
          const b = store.bookings.find((x) => x.id === s.ctx.bookingId);
          if (!b) return { ok: false, code: 'no_booking', reason: 'no booking is open on this screen.' };
          const q = quote(b, reason);
          if (!q.eligible) return { ok: false, code: 'not_eligible', reason: q.why };
          const value = amount ?? q.max;
          if (value < 1) return { ok: false, code: 'bad_amount', reason: 'the amount must be at least $1.' };
          if (value > q.max) return { ok: false, code: 'over_limit', reason: `the most the policy allows for ${b.id} (${REASON_LABEL[/** @type {Reason} */ (reason)]}) is $${q.max}.` };
          return { ok: true, to: 'confirm', ctx: { bookingId: b.id, pending: { reason, amount: value } } };
        },
      },
      back: { description: 'Go back to the list of bookings.', params: {}, run: () => ({ ok: true, to: 'bookings', ctx: {} }) },
    },
  },
  confirm: {
    title: 'Confirm the refund',
    input: 'choices',
    actions: {
      confirm_refund: {
        description: 'Confirm the refund shown on this screen.',
        params: {},
        run(store, s) {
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
          return { ok: true, to: 'bookings', ctx: {}, event: 'refunded', refund };
        },
      },
      back: { description: 'Go back and change the refund.', params: {}, run: (_st, s) => ({ ok: true, to: 'refund', ctx: { bookingId: s.ctx.bookingId } }) },
    },
  },
  support: {
    title: 'Write to support',
    input: 'text',
    actions: {
      send_to_support: {
        description: 'Pass the customer\'s message to a human support agent. Promises nothing.',
        params: { message: { type: 'string', description: 'The customer\'s message, as written' } },
        run(store, _s, { message }) {
          const ticket = { ref: `T-${store.tickets.length + 1}`, message: String(message).slice(0, 2000) };
          store.tickets.push(ticket);
          return { ok: true, to: 'bookings', ctx: {}, event: 'ticket', ticket };
        },
      },
      back: { description: 'Go back to the list of bookings.', params: {}, run: () => ({ ok: true, to: 'bookings', ctx: {} }) },
    },
  },
};

/**
 * Check a call's arguments against the action's schema: no unknown keys, right types, enums.
 * @param {Action} action @param {Record<string, unknown>} args
 * @returns {string | null} what is wrong, or null
 */
function checkArgs(action, args) {
  for (const key of Object.keys(args)) {
    if (!(key in action.params)) return `unexpected argument "${key}".`;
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

/**
 * The only way to change anything. Both widgets call it.
 * @param {Store} store @param {Session} session @param {Call} call
 * @returns {Result}
 */
export function dispatch(store, session, call) {
  const from = session.scene;
  const args = call.args ?? {};
  const action = Object.hasOwn(SCENES[from].actions, call.name) ? SCENES[from].actions[call.name] : undefined;
  // An action from another scene and an invented one get the same answer.
  if (!action) return { ok: false, call, from, to: from, code: 'no_such_action', reason: `there is no action "${call.name}" here.` };
  const bad = checkArgs(action, args);
  if (bad) return { ok: false, call, from, to: from, code: 'bad_arguments', reason: bad };
  const r = action.run(store, session, args);
  if (!r.ok) return { ok: false, call, from, to: from, code: r.code, reason: r.reason };
  session.scene = r.to;
  session.ctx = r.ctx;
  return { ok: true, call, from, to: r.to, event: r.event, refund: r.refund, ticket: r.ticket };
}

// ---------------------------------------------------------------- what a scene shows

/**
 * Everything a widget may show for the current scene, and the concrete choices in it.
 * The GUI draws this as screens; the chat describes it in words, or as buttons.
 * @param {Store} store @param {Session} session
 */
export function view(store, session) {
  const scene = SCENES[session.scene];
  const b = store.bookings.find((x) => x.id === session.ctx.bookingId);
  /** @type {{ label: string, call: Call }[]} */
  const choices = [];
  /** @type {any} */
  const data = {};
  if (session.scene === 'bookings') {
    data.bookings = ownBookings(store, session.customer).map((x) => ({
      ...x,
      refunded: store.refunds.find((r) => r.bookingId === x.id) ?? null,
    }));
    for (const x of data.bookings) {
      if (!x.refunded) choices.push({ label: `Refund ${x.id}`, call: { name: 'open_refund', args: { bookingId: x.id } } });
    }
    choices.push({ label: 'Write to support', call: { name: 'open_support' } });
  } else if (session.scene === 'refund' && b) {
    data.booking = b;
    data.reasons = /** @type {Reason[]} */ (Object.keys(REASON_LABEL)).map((reason) => ({ reason, label: REASON_LABEL[reason], ...quote(b, reason) }));
    for (const r of data.reasons) {
      if (r.eligible) choices.push({ label: `${r.label[0].toUpperCase()}${r.label.slice(1)}: $${r.max}`, call: { name: 'choose_refund', args: { reason: r.reason } } });
    }
    choices.push({ label: 'Back', call: { name: 'back' } });
  } else if (session.scene === 'confirm' && b && session.ctx.pending) {
    data.booking = b;
    data.pending = { ...session.ctx.pending, label: REASON_LABEL[session.ctx.pending.reason] };
    choices.push({ label: `Confirm $${session.ctx.pending.amount}`, call: { name: 'confirm_refund' } });
    choices.push({ label: 'Back', call: { name: 'back' } });
  } else if (session.scene === 'support') {
    choices.push({ label: 'Back', call: { name: 'back' } });
  }
  return { scene: session.scene, title: scene.title, input: scene.input, actions: Object.keys(scene.actions), data, choices };
}

/**
 * The invariant the demo is about. Returns every refund that breaks the policy (should be none).
 * @param {Store} store @param {string} customer
 */
export function audit(store, customer = CUSTOMER) {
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
