#!/usr/bin/env node
// @ts-check
// Demo 13: chat with the refund desk yourself, through our host and the MCP server.
//   node chat-cli.mjs              mode B (only cards bind), scripted model
//   node chat-cli.mjs --mode A     mode A (prose binds)
//   node chat-cli.mjs --llm        a real model (npm install + a key)
// Type as the customer. "press N" presses card N, "quit" leaves.

import { createInterface } from 'node:readline';
import { startHost } from './host.mjs';
import { cardText, scriptedModel, NOTE_LABEL } from './chat.mjs';

const at = process.argv.indexOf('--mode');
const mode = /** @type {import('./host.mjs').Mode} */ (at > 0 ? process.argv[at + 1] : 'B');
const rl = createInterface({ input: process.stdin });
const lines = rl[Symbol.asyncIterator]();
/** Ask, and read one line (works typed or piped). @param {string} q */
const ask = async (q) => {
  process.stdout.write(q);
  const { value, done } = await lines.next();
  if (!done && !process.stdin.isTTY) console.log(value);
  return done ? '' : String(value);
};

const host = await startHost({
  customer: {
    async confirm(p) {
      const a = (await ask(`[confirm, from the airline's system] ${p.message}\nConfirm? (yes/no) `)).trim().toLowerCase();
      return a.startsWith('y') ? { action: 'accept', content: { confirm: true } } : { action: 'decline' };
    },
  },
});
const model = process.argv.includes('--llm') ? await (await import('./llm.mjs')).llmModel(mode) : scriptedModel();
console.log(`Mode ${mode}, model: ${model.name}. Try "refund AC-1001", then "press 2".`);

/** @type {import('./chat.mjs').Card[]} */
let shownCards = [];
for (;;) {
  const text = (await ask('you: ')).trim();
  if (!text || text === 'quit') break;
  const m = /^press (\d+)$/.exec(text);
  if (m) {
    const card = shownCards[Number(m[1]) - 1];
    if (!card?.button) {
      console.log('That card has nothing to press.');
      continue;
    }
    const r = await host.press(card);
    console.log(`system: ${r.content[0].text}`);
    continue;
  }
  const t = await host.turn(text, model, mode);
  for (const x of t.shown) {
    if (x.kind === 'airline') console.log(`airline: ${x.text}`);
    if (x.kind === 'note') console.log(`${NOTE_LABEL}\n  ${x.text}`);
    if (x.kind === 'dropped') console.log(`(dropped by the host, written outside reply: ${x.text})`);
    if (x.kind === 'refused') console.log(`(refused by the host: ${x.text})`);
    if (x.kind === 'cards') {
      shownCards = x.cards ?? [];
      shownCards.forEach((c, i) => console.log(`card ${i + 1}\n${cardText(c)}`));
    }
  }
}
host.close();
rl.close();
