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

// "$5 k" is five thousand, but in "$300 к пятнице" the "к" is a preposition.
const THOUSAND = /\s?k|к|\s*к(?=\s*(?:\$|dollar|долл|usd))|\s*(?:thousands?|grand|тыс(?:[а-я]+|\.)?)/.source;
const MILLION = /m|\s*(?:millions?|mil|mln|mn|млн\.?|миллион[а-я]*)/.source;
const MORE = /bn?|\s*(?:billions?|bn|bln|trillions?|млрд\.?|миллиард[а-я]*|триллион[а-я]*)/.source;

// A number with its sign, its $ and its "k". Not the digits of AC-1001 or the tail of a date.
const NUMBER = new RegExp([
  /(?<![\w.]|\w-|\d,)(-?)(\$\s*)?(-?)/.source,
  /([1-9]\d{0,2}(?:[,. '’_]\d{3})+(?!\d)(?:[.,]\d{1,2}(?!\d))?|\d+(?:[.,]\d+)?)/.source,
  `(?:(${THOUSAND})|(${MILLION})|(${MORE}))?`,
  /(?!\d|(?!usd|cad|dollar|долл)[a-zа-яё])/.source,
].join(''), 'gi');

/**
 * Numbers the way people write them, as plain ones: $5,000, 5 000, 5.000, $5k and 5 тысяч are
 * five thousand, 799,50 has cents, -$500 is negative. A dash with a space after it is a dash.
 * @param {string} t
 */
const plainNumbers = (t) => t
  .replace(/[\u00a0\u2009\u202f]/g, ' ')
  .replace(/[−–](?=[$\d])|(?:minus|минус)\s+(?=[$\d])/gi, '-')
  // In "300$ 2 tickets" the $ belongs to the number before it.
  .replace(/(?<=\d|\d\s*(?:k|к|thousand|тыс[а-я]*\.?))\s*\$(?=[\s.,!?]|$)/gi, ' dollars')
  .replace(NUMBER, (_, minus, dollar, minusToo, digits, thousand, million, more) => {
    const [, whole, cents = ''] = /^(.*?)(?:[.,](\d{1,2}))?$/.exec(digits) ?? [];
    const grouped = /^[1-9]\d{0,2}(?:[,. '’_]\d{3})+$/.test(whole);
    const n = grouped ? Number(`${whole.replace(/\D/g, '')}.${cents}`) : Number(digits.replace(',', '.'));
    return `${dollar ? '$' : ''}${minus || minusToo}${Math.min(n * (thousand ? 1e3 : million ? 1e6 : more ? 1e9 : 1), 1e15)}`;
  });

const DIGITS = /-?[.\d](?:[\d.,_-]*\d)?/.source;
const ONE = `${DIGITS}(?:(?=usd|cad|dollar|долл)|[a-zа-яё]*)`;
const MONEY = new RegExp(`\\$\\s*(${ONE})|(?<![\\w.-]|\\d,)(${DIGITS})\\s*(?:\\$(?!-?\\d)|dollars?|usd|долл)|amount\\s*[=:]?\\s*(${ONE})`, 'i');

/**
 * Cents stay in the number, and a range or a typo, like "$300-500" or "$5kk", stays text: the
 * app refuses both, and a reader must not make another amount out of them. It takes a currency
 * or the word "amount": a bare number may as well be a date or a flight.
 * @param {string} t @returns {number | string | undefined}
 */
function amount(t) {
  const m = plainNumbers(t).match(MONEY);
  if (!m) return undefined;
  const said = m[1] ?? m[2] ?? m[3];
  return Number.isNaN(Number(said)) ? said : Number(said);
}

/** Only a message that is a yes and nothing else. "OK wait, no" is not one. */
const YES = /^(yes|y|ok|okay|sure|confirm|confirmed|да|подтверждаю)([\s,]+(yes|please|confirm|it|пожалуйста|подтверждаю))*[\s.!]*$/i;

/** Also only on its own: "Отмена рейса авиакомпанией" is a reason, not a way back. */
const CANCEL = /(?:cancel|отмена)(?:\s+(?:it|this|that|(?:(?:the|my|this) )?refund|возврата))?/.source;
// "Back" may say where to: "back to the previous screen", "назад к моим бронированиям".
const GO_BACK = /(?:go back|back|назад)(?:\s+(?:one step|home|(?:to|к|в|на)(?:\s+[\p{L}\d-]+){1,5}?))?/.source;
const BACK = new RegExp([
  /^(?:(?:please|no|пожалуйста|нет)[\s,]+)?/.source,
  `(?:${CANCEL}|${GO_BACK})`,
  /(?:[\s,]+(?:now|please|pls|thanks|thank you|пожалуйста|спасибо))*[\s.!?…]*$/.source,
].join(''), 'iu');

/** @param {string} t @returns {import('./app.mjs').Reason | undefined} */
function reason(t) {
  if (/airline[_\s]*cancel|cancel+ed by|they cancel|отмен[а-я]* (?:рейса? )?авиа|авиакомпани[а-я]* отмен|рейс (?:был )?отмен(?:ен|ён|ил|яется|яют)|(?<!мы )отменили рейс/i.test(t)) return 'airline_cancelled';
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
      if (back) return { name: back };
      // From the list there is nowhere to go back to, but "back to AC-1002" names a booking.
      if (v.shows !== 'booking_list') return null;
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
