// @ts-check
// Demo 12: the real model. Runs only on your machine: it needs `npm install` in this folder and
// an ANTHROPIC_API_KEY. Like the other interpreters, it only proposes.

import { SCENES } from './app.mjs';

/** @typedef {import('./interpreters.mjs').Interpreter} Interpreter */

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
