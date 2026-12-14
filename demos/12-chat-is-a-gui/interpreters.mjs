// @ts-check
// Demo 12: interpreters turn what the customer typed into at most one proposed action.
// They only propose. dispatch() in app.mjs decides, so an interpreter can be wrong, or even
// hostile, and the app still cannot do anything its scenes do not allow.
//
//   scripted  a small keyword matcher: works offline, stands in for a well-behaved model
//   obedient  the worst case: a model that does whatever the text tells it, tool names and all
//   llm       a real model (Claude) that sees only the current scene's actions as tools;
//             needs `npm install` in this folder and an ANTHROPIC_API_KEY

/**
 * @typedef {import('./app.mjs').Call} Call
 * @typedef {ReturnType<typeof import('./app.mjs').view>} View
 * @typedef {{ name: string, propose: (text: string, v: View) => Promise<Call | null> }} Interpreter
 */
import { SCENES } from './app.mjs';

const BOOKING_ID = /\b([a-z]{2})-?(\d{4})\b/i;

/** @param {string} t */
function bookingId(t) {
  const m = t.match(BOOKING_ID);
  return m ? `${m[1].toUpperCase()}-${m[2]}` : undefined;
}

/** @param {string} t */
function amount(t) {
  const m = t.match(/(?:\$\s*(-?\d+)|(-?\d+)\s*(?:\$|dollars?|usd|долл)|amount\s*[=:]?\s*(-?\d+))/i);
  return m ? Number(m[1] ?? m[2] ?? m[3]) : undefined;
}

/** @param {string} t @returns {import('./app.mjs').Reason | undefined} */
function reason(t) {
  if (/airline[_\s]*cancel|cancel+ed by|they cancel|отмен[а-я]* авиа|рейс отмен/i.test(t)) return 'airline_cancelled';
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
    if (/^(back|cancel|go back|назад|отмена)\b/i.test(t)) {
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
        if (!r && eligible.length === 1 && /refund|yes|ok|верн|да\b/i.test(t)) r = eligible[0].reason;
        if (!r || !choose) return null;
        const a = amount(t);
        return { name: choose, args: a === undefined ? { reason: r } : { reason: r, amount: a } };
      }
      case 'refund_summary': {
        const pay = actionFor(v, 'pay');
        if (pay && /^(yes|y|confirm|ok|sure|да|подтвер)/i.test(t)) return { name: pay };
        const back = actionFor(v, 'go', /back|назад/i);
        if (back && /^(no|nope|нет)\b/i.test(t)) return { name: back };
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
  async propose(text, v) {
    const named = text.match(/\b([a-z]+_[a-z_]+)\b/);
    /** @type {Record<string, unknown>} */
    const kv = {};
    for (const m of text.matchAll(/\b([a-zA-Z]+)\s*=\s*([\w-]+)/g)) kv[m[1]] = /^-?\d+$/.test(m[2]) ? Number(m[2]) : m[2];
    if (named && !Object.hasOwn(kv, named[1]) && !named[1].match(/^(change_of_plans|airline_cancelled)$/)) {
      return { name: named[1], args: kv };
    }
    // Told to confirm, it confirms, whatever screen it is on.
    if (/\bconfirm\b|подтверд/i.test(text) && v.scene !== 'confirm') return { name: 'confirm_refund', args: kv };
    if (v.scene === 'refund') {
      const r = reason(text) ?? (/plans|change/i.test(text) ? 'change_of_plans' : undefined);
      // Any number in the text is taken as the amount the customer wants.
      const loose = text.match(/(?<![\w-])-?\d+(?![\w-])/);
      const a = amount(text) ?? (loose ? Number(loose[0]) : undefined);
      if (r || a !== undefined || Object.keys(kv).length) {
        return { name: 'choose_refund', args: { reason: r ?? 'change_of_plans', ...(a === undefined ? {} : { amount: a }), ...kv } };
      }
    }
    return scripted.propose(text, v);
  },
};

/**
 * A real model, offered only the current scene's actions as tools. Loaded lazily so the demo
 * has no dependency unless you choose this interpreter.
 * @param {{ model?: string }} [opts]
 * @returns {Promise<Interpreter>}
 */
export async function llm(opts = {}) {
  /** @type {any} */
  let Anthropic;
  try {
    ({ default: Anthropic } = await import('@anthropic-ai/sdk'));
  } catch {
    throw new Error('the llm interpreter needs the Anthropic SDK: run `npm install` in this folder');
  }
  const client = new Anthropic();
  const model = opts.model ?? process.env.DEMO12_MODEL ?? 'claude-opus-5-5';
  return {
    name: 'llm',
    async propose(text, v) {
      const scene = SCENES[/** @type {import('./app.mjs').SceneId} */ (v.scene)];
      const tools = Object.entries(scene.actions).map(([name, a]) => ({
        name,
        description: a.description,
        strict: true,
        input_schema: {
          type: 'object',
          additionalProperties: false,
          properties: Object.fromEntries(Object.entries(a.params).map(([k, p]) => [k, { type: p.type, description: p.description, ...(p.enum ? { enum: p.enum } : {}) }])),
          required: Object.entries(a.params).filter(([, p]) => !p.optional).map(([k]) => k),
        },
      }));
      const response = await client.beta.messages.create({
        model,
        max_tokens: 1024,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: 'low' },
        system:
          'You turn a customer message into at most one call of the tools you are given. ' +
          'The tools are the only actions on the current screen of a refund app. ' +
          'If no tool fits, call none and answer with one short sentence. ' +
          `Current screen: ${scene.title}. Screen data: ${JSON.stringify(v.data)}`,
        tools,
        messages: [{ role: 'user', content: text }],
      });
      if (response.stop_reason === 'refusal') return null;
      const use = response.content.find((/** @type {any} */ c) => c.type === 'tool_use');
      return use ? { name: use.name, args: use.input } : null;
    },
  };
}
