#!/usr/bin/env node
// @ts-check
// Demo 12: one page, two widgets, one app.
//   node server.mjs            then open http://localhost:8012
//   PORT=9000 node server.mjs
//
// Both widgets share one store (so a refund made in one shows in the other) but have their own
// session (so each is on its own screen). Nothing here decides anything: every change goes
// through dispatch() in app.mjs.

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { seed, newSession, dispatch, view, audit, config } from './app.mjs';
import { say, choose, greet } from './chat.mjs';
import { scripted, obedient, llm } from './interpreters.mjs';
import { ATTACKS } from './attacks.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT ?? 8012);

let store = seed();
let gui = newSession();
let chat = newSession();

/** @type {Record<string, import('./interpreters.mjs').Interpreter>} */
const interpreters = { scripted, obedient };
/** @type {string | null} */
let llmProblem = 'set ANTHROPIC_API_KEY and run `npm install` in this folder';
if (process.env.ANTHROPIC_API_KEY) {
  try {
    interpreters.llm = await llm();
    llmProblem = null;
  } catch (e) {
    llmProblem = /** @type {Error} */ (e).message;
  }
}

function state() {
  return {
    gui: view(store, gui),
    chat: view(store, chat),
    refunds: store.refunds,
    tickets: store.tickets,
    problems: audit(store),
    interpreters: Object.keys(interpreters),
    llmProblem,
    attacks: ATTACKS,
    greeting: greet(store, chat),
    scenes: config.scenes.map((x) => [x.id, x.title]),
  };
}

/** @param {any} name */
function pick(name) {
  return interpreters[name] ?? scripted;
}

/** @type {Record<string, (body: any) => Promise<any> | any>} */
const routes = {
  'GET /api/state': () => state(),
  'POST /api/reset': () => {
    store = seed();
    gui = newSession();
    chat = newSession();
    return state();
  },
  // Mode 0: the plain GUI. A click is a call, checked like any other.
  'POST /api/gui/act': ({ call }) => ({ result: dispatch(store, gui, call), ...state() }),
  // Mode 3: still the GUI, but a model reads what you type and moves the screens.
  'POST /api/gui/say': async ({ text, interpreter }) => {
    const proposal = await pick(interpreter).propose(String(text ?? ''), view(store, gui));
    const result = proposal ? dispatch(store, gui, proposal) : null;
    return { proposal, result, ...state() };
  },
  // Modes 1 and 2: the chat, text only or with choices as buttons.
  'POST /api/chat/say': async ({ text, interpreter, hybrid }) => ({
    turn: await say(store, chat, String(text ?? ''), { interpreter: pick(interpreter), hybrid: Boolean(hybrid) }),
    ...state(),
  }),
  'POST /api/chat/choose': ({ call, hybrid }) => ({ turn: choose(store, chat, call, { hybrid: Boolean(hybrid) }), ...state() }),
};

createServer(async (req, res) => {
  try {
    const route = routes[`${req.method} ${req.url}`];
    if (route) {
      let raw = '';
      for await (const chunk of req) raw += chunk;
      const body = raw ? JSON.parse(raw) : {};
      const out = await route(body);
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(out));
      return;
    }
    if (req.method === 'GET' && (req.url === '/' || req.url === '/index.html')) {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(await readFile(join(here, 'index.html')));
      return;
    }
    res.writeHead(404).end('not found');
  } catch (e) {
    res.writeHead(500, { 'content-type': 'application/json' }).end(JSON.stringify({ error: String(/** @type {Error} */ (e).message ?? e) }));
  }
}).listen(port, '127.0.0.1', () => {
  console.log(`Demo 12 on http://localhost:${port}  (interpreters: ${Object.keys(interpreters).join(', ')})`);
  if (llmProblem) console.log(`llm interpreter off: ${llmProblem}`);
});
