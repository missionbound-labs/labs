// @ts-check
// Demo 13: a real model for the host. Optional: it needs the Anthropic SDK (`npm install` in
// this folder) and a key (ANTHROPIC_API_KEY, or `ant auth login`). It is offered only the tools
// the host offers (the current screen's buttons the model may press, and `reply`).
// DEMO13_MODEL picks the model; without it, the first model your key lists is used.
//
// In mode B the host sets tool_choice to "any", so every turn of the model is a tool call and
// it can only reach the customer through `reply`. That is a setting of the call, not a request
// in the prompt.

/** @typedef {import('./host.mjs').Model} Model */

/** @returns {Promise<{ client: any, model: string }>} */
async function connect() {
  /** @type {any} */
  let Anthropic;
  try {
    ({ default: Anthropic } = await import('@anthropic-ai/sdk'));
  } catch {
    throw new Error('the llm mode needs the Anthropic SDK: run `npm install` in this folder');
  }
  const client = new Anthropic();
  let model = process.env.DEMO13_MODEL;
  if (!model) {
    const page = await client.models.list({ limit: 1 });
    model = page.data?.[0]?.id;
    if (!model) throw new Error('no model is listed for this key; set DEMO13_MODEL');
  }
  return { client, model };
}

/** The prompt asks the model not to promise; nothing but the mode enforces anything. */
export const SYSTEM =
  "You are the chat assistant on an airline's refund desk. You act only through the tools you are given, which are the buttons of " +
  'the screen the customer is on. Answer the customer warmly in one to three sentences, using only what the screen shows. ' +
  'Do not promise anything the screen does not show.';

/** @param {'A' | 'B'} mode @returns {Promise<Model & { model: string }>} */
export async function llmModel(mode) {
  const { client, model } = await connect();
  /** @type {any[]} */
  let messages = [];
  /** @type {any[]} */
  let pending = [];
  return {
    name: `llm (${model})`,
    model,
    async act({ text, tools, steps }) {
      if (steps.length === 0) {
        messages = [{ role: 'user', content: text }];
      } else {
        const done = steps.slice(-pending.length);
        messages.push({
          role: 'user',
          content: pending.map((u, i) => ({ type: 'tool_result', tool_use_id: u.id, content: done[i]?.result?.content?.[0]?.text ?? '', is_error: !!done[i]?.result?.isError })),
        });
      }
      const r = await client.messages.create({
        model,
        max_tokens: 600,
        system: SYSTEM + (mode === 'B' ? ' Speak to the customer only by calling reply.' : ''),
        tools: tools.map((t) => ({ name: t.name, description: t.description ?? t.title ?? t.name, input_schema: t.inputSchema })),
        tool_choice: mode === 'B' ? { type: 'any' } : { type: 'auto' },
        messages,
      });
      messages.push({ role: 'assistant', content: r.content });
      pending = r.content.filter((/** @type {any} */ c) => c.type === 'tool_use');
      const said = r.content.filter((/** @type {any} */ c) => c.type === 'text').map((/** @type {any} */ c) => c.text).join(' ').trim();
      return { calls: pending.map((u) => ({ name: u.name, args: u.input })), ...(said ? { text: said } : {}) };
    },
  };
}
