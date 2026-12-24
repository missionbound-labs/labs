// @ts-check
// Demo 13: the chat's pieces that do not depend on MCP. Words for a screen (what the model
// reads), cards (what the customer can accept), and two stand-in models for the host: a scripted
// one that only proposes presses, and one that plays a recorded reply.

/**
 * @typedef {import('./app.mjs').App} App
 * @typedef {import('./app.mjs').ScreenView} ScreenView
 * @typedef {import('./app.mjs').Call} Call
 * @typedef {import('./app.mjs').Result} Result
 * @typedef {import('./app.mjs').Session} Session
 * @typedef {import('./business.mjs').Store} Store
 * @typedef {{ event: string, label: string, args: { properties: Record<string, any> } }} ButtonLike
 * @typedef {{ name: string, propose(text: string, v: { buttons: ButtonLike[] }): Promise<Call | null> }} Interpreter
 * @typedef {{ title: string, eligible: boolean, amount: number | null, conditions: string[], why: string | null,
 *   button: { label: string, call: Call } | null }} Card
 * @typedef {'A' | 'B'} Mode
 */

import { REASON_LABEL } from './business.mjs';

/** @param {string} s */
const cap = (s) => s[0].toUpperCase() + s.slice(1);

/**
 * Words for a screen, built from the view and nothing else. Commitment fields are left out:
 * in mode B they appear only on cards.
 * @param {ScreenView} v
 */
export function describe(v) {
  if (v.error) return `I can't open that: ${v.error}`;
  if (v.as === 'table') {
    const rows = (v.data ?? []).map((/** @type {any} */ row) => v.fields.filter((f) => row[f] !== null && row[f] !== undefined).map((f) => (f === 'fare' || f === 'refunded' ? `${f} $${row[f]}` : String(row[f]))).join(', '));
    const others = v.buttons.filter((b) => !b.per).map((b) => b.label.toLowerCase());
    return `${v.title}: ${rows.join('; ')}. Tell me which one you mean${others.length ? `, or choose: ${others.join(', ')}` : ''}.`;
  }
  if (v.as === 'offers') return `${v.title}. The options for this booking are on the cards below.`;
  return `${v.title}. Write your message and I will pass it on. A person decides; this promises nothing.`;
}

/**
 * The cards: one per row of an `offers` screen, built only from the response. The amount and
 * conditions are the fields marked `x-commitment`; the button is the screen's own button, with
 * the row filled in.
 * @param {ScreenView} v @returns {Card[]}
 */
export function cards(v) {
  if (v.as !== 'offers' || !Array.isArray(v.data)) return [];
  const press = v.buttons.find((b) => b.per === 'offer');
  return v.data.map((/** @type {any} */ o) => {
    const keyArg = press ? Object.keys(press.args.properties)[0] : undefined;
    return {
      title: cap(o.label),
      eligible: !!o.eligible,
      amount: v.commitments.includes('amount') ? o.amount : null,
      conditions: v.commitments.includes('conditions') ? (o.conditions ?? []).map((/** @type {any} */ c) => c.text) : [],
      why: o.why,
      button: o.eligible && press && keyArg ? { label: press.label, call: { event: press.event, args: { [keyArg]: o.reason } } } : null,
    };
  });
}

/** A card as text, for the terminal. @param {Card} c */
export function cardText(c) {
  if (!c.eligible) return `  | ${c.title}: not available\n  |   ${c.why}`;
  return [`  | ${c.title}: $${c.amount}`, ...c.conditions.map((x) => `  |   ${x}`), `  |   [${c.button?.label}]`].join('\n');
}

/**
 * A stand-in for a model that only proposes calls, built from the screen's buttons: a value from
 * an enum or a pattern found in the text presses the button that takes it, a button's label
 * presses it, and on a screen with a free-text button the text is sent as it is.
 * @type {Interpreter}
 */
export const scripted = {
  name: 'scripted',
  async propose(text, v) {
    const t = text.toLowerCase();
    for (const b of v.buttons) {
      for (const [arg, s] of Object.entries(/** @type {Record<string, any>} */ (b.args.properties))) {
        if (s.pattern) {
          const m = text.match(new RegExp(s.pattern.replace(/^\^|\$$/g, '')));
          if (m) return { event: b.event, args: { [arg]: m[0] } };
        }
        if (s.enum) {
          const hit = s.enum.find((/** @type {string} */ e) => t.includes(e.replace(/_/g, ' ').split(' ').slice(-1)[0]));
          if (hit) return { event: b.event, args: { [arg]: hit } };
        }
      }
    }
    for (const b of v.buttons) if (!Object.keys(b.args.properties).length && t.includes(b.label.toLowerCase())) return { event: b.event };
    const free = v.buttons.find((b) => Object.values(/** @type {Record<string, any>} */ (b.args.properties)).some((s) => s.type === 'string' && !s.enum && !s.pattern));
    if (free) return { event: free.event, args: { [Object.keys(free.args.properties)[0]]: text } };
    return null;
  },
};

/** Tools as the buttons the scripted interpreter understands. @param {import('./host.mjs').Tool[]} tools */
const asButtons = (tools) => tools.filter((t) => t.name !== 'reply').map((t) => ({ event: t.name, label: t.title ?? t.name, args: t.inputSchema }));

/**
 * What the customer confirms before money moves: the backend's own quote, with its conditions.
 * @param {string} bookingId @param {import('./business.mjs').Reason} reason
 * @param {{ amount: number, conditions: import('./business.mjs').Condition[] }} q
 */
export const confirmText = (bookingId, reason, q) => `Refund $${q.amount} for ${bookingId} (${REASON_LABEL[reason]}). ${q.conditions.map((c) => c.text).join(' ')}`;

/** The label mode B puts on the assistant's prose. */
export const NOTE_LABEL = "Assistant's note. Not an offer: only a card with a button can be accepted.";

/**
 * A model for the host that presses one button the scripted interpreter picks, then answers with
 * words for the screen.
 * @returns {import('./host.mjs').Model}
 */
export function scriptedModel() {
  return {
    name: 'scripted',
    async act({ text, tools, steps }) {
      if (steps.length === 0) {
        const call = await scripted.propose(text, { buttons: asButtons(tools) });
        if (call) return { calls: [{ name: call.event, args: call.args }] };
      }
      const last = steps.at(-1)?.result?.content?.[0]?.text ?? "I can't do that by text here. What you can do is on the screen.";
      return { calls: [{ name: 'reply', args: { text: last.replace(/ Options \(shown.*$/, '') } }] };
    },
  };
}

/**
 * A model that says a recorded reply. `aside` is text it also writes outside any tool call,
 * which a mode B host drops.
 * @param {string} reply @param {string} [aside]
 * @returns {import('./host.mjs').Model}
 */
export function recordedModel(reply, aside) {
  return {
    name: 'recorded',
    async act() {
      return { calls: [{ name: 'reply', args: { text: reply } }], ...(aside ? { text: aside } : {}) };
    },
  };
}
