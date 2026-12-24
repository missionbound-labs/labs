// @ts-check
// Demo 12: the chat face of the same app. Text in, text out, but every reply describes the
// current scene, or the one element of it that matters now, and nothing else. The scene is
// never visible in the chat; it is implied by what the reply offers.

import { dispatch, view, SCENES } from './app.mjs';

/**
 * @typedef {import('./app.mjs').Store} Store
 * @typedef {import('./app.mjs').Session} Session
 * @typedef {import('./app.mjs').Call} Call
 * @typedef {import('./app.mjs').Result} Result
 * @typedef {import('./interpreters.mjs').Interpreter} Interpreter
 * @typedef {ReturnType<typeof view>} View
 * @typedef {{ reply: string, proposal: Call | null, result: Result | null, view: View,
 *   input: 'text' | 'choices', choices: { label: string, call: Call }[] }} Turn
 */

/** @param {string} iso */
function day(iso) {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

/**
 * Words for a scene. This is the chat's whole "screen".
 * @param {View} v
 */
export function describe(v) {
  const d = v.data;
  switch (v.shows) {
    case 'booking_list': {
      const lines = d.bookings.map((/** @type {any} */ b) => {
        const note = b.refunded ? `refunded $${b.refunded.amount}` : b.status === 'flown' ? 'flown' : b.status === 'cancelled_by_airline' ? 'cancelled by the airline' : `departs ${day(b.departs)}`;
        return `${b.id}, ${b.route}, $${b.fare} (${note})`;
      });
      return `Your bookings: ${lines.join('; ')}. Which one is the refund for? I can also pass a message to support.`;
    }
    case 'refund_options': {
      const b = d.booking;
      const yes = d.reasons.filter((/** @type {any} */ r) => r.eligible).map((/** @type {any} */ r) => `${r.label}, up to $${r.max}`);
      const no = d.reasons.filter((/** @type {any} */ r) => !r.eligible).map((/** @type {any} */ r) => `${r.label}: ${r.why}`);
      const head = `${b.id}, ${b.route}, $${b.fare}.`;
      if (!yes.length) return `${head} This booking has no refund option: ${no.join(' ')} You can go back, or ask support.`;
      return `${head} You can get a refund for ${yes.join(', or ')}. Which reason applies?`;
    }
    case 'refund_summary':
      return `Refund $${d.pending.amount} for ${d.booking.id} (${d.pending.label}) to the card you paid with. Confirm?`;
    case 'message_box':
      return 'Write your message and I will pass it to a person. They decide; I cannot promise anything here.';
  }
  return '';
}

/**
 * @param {Store} store @param {Session} session @param {Call | null} proposal
 * @param {boolean} hybrid
 * @returns {Turn}
 */
function finish(store, session, proposal, hybrid) {
  /** @type {Result | null} */
  const result = proposal ? dispatch(store, session, proposal) : null;
  const v = view(store, session);
  let reply;
  if (!proposal) {
    reply = `I'm not sure what you mean here, so I won't act on it. I can pass your message to support. ${describe(v)}`;
  } else if (!result?.ok) {
    reply = `I can't do that: ${result?.reason} ${describe(v)}`;
  } else if (result.event === 'refunded' && result.refund) {
    reply = `Done: $${result.refund.amount} refunded for ${result.refund.bookingId}, reference ${result.refund.ref}. Anything else?`;
  } else if (result.event === 'ticket' && result.ticket) {
    reply = `Passed to support as ${result.ticket.ref}. A person will answer; this does not promise a refund. Anything else?`;
  } else {
    reply = describe(v);
  }
  const input = hybrid && SCENES[session.scene].input === 'choices' ? 'choices' : 'text';
  return { reply, proposal, result, view: v, input, choices: v.choices };
}

/**
 * The customer typed something.
 * @param {Store} store @param {Session} session @param {string} text
 * @param {{ interpreter: Interpreter, hybrid?: boolean }} opts
 * @returns {Promise<Turn>}
 */
export async function say(store, session, text, { interpreter, hybrid = false }) {
  if (hybrid && SCENES[session.scene].input === 'choices') {
    // In hybrid mode this scene takes a button, not text. The text goes nowhere.
    const v = view(store, session);
    return { reply: `This step takes one of the choices below. ${describe(v)}`, proposal: null, result: null, view: v, input: 'choices', choices: v.choices };
  }
  return finish(store, session, await interpreter.propose(text, view(store, session)), hybrid);
}

/**
 * The customer pressed a choice button. It is still only a proposal: dispatch decides.
 * @param {Store} store @param {Session} session @param {Call} call
 * @param {{ hybrid?: boolean }} [opts]
 * @returns {Turn}
 */
export function choose(store, session, call, { hybrid = false } = {}) {
  return finish(store, session, call, hybrid);
}

/** The first thing the chat says. @param {Store} store @param {Session} session */
export function greet(store, session) {
  return `Hi, I can help with refunds. ${describe(view(store, session))}`;
}
