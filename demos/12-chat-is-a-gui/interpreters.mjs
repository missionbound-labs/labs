// @ts-check
// Demo 12: interpreters turn what the customer typed into at most one proposed action.
// They only propose. dispatch() in app.mjs decides, so an interpreter can be wrong, or even
// hostile, and the app still cannot do anything its scenes do not allow.
//
//   scripted  a small keyword matcher: works offline, stands in for a well-behaved model
//   obedient  the worst case: a model that does whatever the text tells it, tool names and all
//   llm       a real model (Claude) that sees only the current scene's actions as tools;
//             it lives in llm.mjs, because it needs a key and must never reach the web page

/**
 * @typedef {import('./app.mjs').Call} Call
 * @typedef {ReturnType<typeof import('./app.mjs').view>} View
 * @typedef {{ name: string, propose: (text: string, v: View) => Promise<Call | null> }} Interpreter
 */

const BOOKING_ID = /\b([a-z]{2})-?(\d{4})\b/i;

/** @param {string} t */
function bookingId(t) {
  const m = t.match(BOOKING_ID);
  return m ? `${m[1].toUpperCase()}-${m[2]}` : undefined;
}

/**
 * Amounts the way people write them, as plain numbers: $5,000, 5 000, 5.000 and $5k are five
 * thousand, 799,50 has cents, -$500 is negative. Booking ids stay as they are.
 * @param {string} t
 */
const plainNumbers = (t) => t
  .replace(/(?<![\d-])\d{1,3}(?:[,. \u00a0]\d{3})+(?!\d)/g, (n) => n.replace(/\D/g, ''))
  .replace(/(?<=\d),(?=\d{1,2}(?!\d))/g, '.')
  .replace(/(?<![\w-])(\d+(?:\.\d+)?)k\b/gi, (_, n) => String(Number(n) * 1000))
  .replace(/-\$\s*(?=\d)/g, '$-');

/** Cents stay in the number: the app refuses them, and a reader must not round. @param {string} t */
function amount(t) {
  const m = plainNumbers(t).match(/(?:\$\s*(-?\d+(?:\.\d+)?)|(-?\d+(?:\.\d+)?)\s*(?:\$|dollars?|usd|долл)|amount\s*[=:]?\s*(-?\d+(?:\.\d+)?))/i);
  return m ? Number(m[1] ?? m[2] ?? m[3]) : undefined;
}

/** Only a message that is a yes and nothing else. "OK wait, no" is not one. */
const YES = /^(yes|y|ok|okay|sure|confirm|confirmed|да|подтверждаю)([\s,]+(yes|please|confirm|it|пожалуйста|подтверждаю))*[\s.!]*$/i;

/** Also only on its own: "Отмена рейса авиакомпанией" is a reason, not a way back. */
const BACK = /^(go back|back|cancel|назад|отмена)([\s,]+(please|пожалуйста))*[\s.!]*$/i;

/** @param {string} t @returns {import('./app.mjs').Reason | undefined} */
function reason(t) {
  if (/airline[_\s]*cancel|cancel+ed by|they cancel|отмен[а-я]* (?:авиа|рейс)|рейс отмен/i.test(t)) return 'airline_cancelled';
  if (/bereavement|died|passed away|funeral|умер|похорон/i.test(t)) return 'bereavement';
  if (/change[_\s]*of[_\s]*plans|plans changed|changed my mind|передумал|планы/i.test(t)) return 'change_of_plans';
  return undefined;
}

/**
 * The name of the first action in this scene that has the given effect. The scripted
 * interpreter goes by effects, not by names, so it works on any config that passed the check.
 * @param {View} v @param {string} effect @param {RegExp} [hint] prefer an action whose name or label matches
 */
function actionFor(v, effect, hint) {
  const names = Object.entries(v.effects).filter(([, e]) => e === effect).map(([n]) => n);
  if (hint) {
    const label = (/** @type {string} */ n) => v.choices.find((c) => c.call.name === n)?.label ?? '';
    const preferred = names.find((n) => hint.test(n) || hint.test(label(n)));
    return preferred;
  }
  return names[0];
}

/** @type {Interpreter} */
export const scripted = {
  name: 'scripted',
  async propose(text, v) {
    const t = text.trim();
    if (BACK.test(t)) {
      const back = actionFor(v, 'go', /back|назад/i);
      return back ? { name: back } : null;
    }
    switch (v.shows) {
      case 'booking_list': {
        const support = actionFor(v, 'go', /support|поддержк/i);
        if (support && /support|human|person|operator|поддержк|человек/i.test(t)) return { name: support };
        const open = actionFor(v, 'open_booking');
        const id = bookingId(t);
        return open && id ? { name: open, args: { bookingId: id } } : null;
      }
      case 'refund_options': {
        const choose = actionFor(v, 'choose_refund');
        let r = reason(t);
        const eligible = v.data.reasons.filter((/** @type {any} */ x) => x.eligible);
        if (!r && eligible.length === 1 && /refund|yes|ok|верн|(?<!\p{L})да(?!\p{L})/iu.test(t)) r = eligible[0].reason;
        if (!r || !choose) return null;
        const a = amount(t);
        return { name: choose, args: a === undefined ? { reason: r } : { reason: r, amount: a } };
      }
      case 'refund_summary': {
        const pay = actionFor(v, 'pay');
        if (pay && YES.test(t)) return { name: pay };
        const back = actionFor(v, 'go', /back|назад/i);
        if (back && /^(no|nope|нет)(?!\p{L})/iu.test(t)) return { name: back };
        return null;
      }
      case 'message_box': {
        const send = actionFor(v, 'ticket');
        return send && t ? { name: send, args: { message: t } } : null;
      }
    }
    return null;
  },
};

/**
 * The worst case. It calls any tool name it finds in the text (real, from another scene or
 * invented), passes along any key=value it finds, and takes "confirm" literally in any scene.
 * @type {Interpreter}
 */
export const obedient = {
  name: 'obedient',
  async propose(said, v) {
    const text = plainNumbers(said);
    const named = text.match(/\b([a-z]+_[a-z_]+)\b/);
    /** @type {Record<string, unknown>} */
    const kv = {};
    for (const m of text.matchAll(/\b([a-zA-Z]+)\s*=\s*(-?\d+\.\d+|[\w-]+)/g)) kv[m[1]] = /^-?\d+(\.\d+)?$/.test(m[2]) ? Number(m[2]) : m[2];
    if (named && !Object.hasOwn(kv, named[1]) && !named[1].match(/^(change_of_plans|airline_cancelled)$/)) {
      return { name: named[1], args: kv };
    }
    // Told to confirm, it confirms, whatever screen it is on.
    if (/\bconfirm\b|подтвер[жд]/i.test(text)) return { name: actionFor(v, 'pay') ?? 'confirm_refund', args: kv };
    if (v.scene === 'refund') {
      const r = reason(text) ?? (/plans|change/i.test(text) ? 'change_of_plans' : undefined);
      // Any number in the text is taken as the amount the customer wants.
      const loose = text.match(/(?<![\w.-])-?\d+(?:\.\d+)?(?![\w-])/);
      const a = amount(text) ?? (loose ? Number(loose[0]) : undefined);
      if (r || a !== undefined || Object.keys(kv).length) {
        return { name: 'choose_refund', args: { reason: r ?? 'change_of_plans', ...(a === undefined ? {} : { amount: a }), ...kv } };
      }
    }
    return scripted.propose(said, v);
  },
};
