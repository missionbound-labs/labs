#!/usr/bin/env node
// @ts-check
// Demo 12: shows the page at http://127.0.0.1:8012/ (PORT=9000 picks another port).
// The page runs the app itself, so this only hands out the files below. With ANTHROPIC_API_KEY
// set and the SDK installed it also passes one question to Claude and brings back the proposal.
// It decides nothing: the page still puts the proposal through dispatch().

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { SCENES } from './app.mjs';
import { llm } from './llm.mjs';

export const files = ['index.html', 'style.css', 'ui.mjs', 'app.mjs', 'app.config.json', 'config.mjs', 'chat.mjs', 'interpreters.mjs', 'attacks.mjs', 'bad-configs.mjs'];
/** @type {Record<string, string>} */
const types = { '.html': 'text/html', '.css': 'text/css', '.mjs': 'text/javascript', '.json': 'application/json' };

/** @param {import('./interpreters.mjs').Interpreter | null} [claude] */
export const createPages = (claude = null) => createServer(async (req, res) => {
  const port = req.socket.localPort;
  if (![`127.0.0.1:${port}`, `localhost:${port}`].includes(req.headers.host ?? '')) return void res.writeHead(403).end();
  const file = (req.url ?? '/').split('?')[0].slice(1) || 'index.html';
  if (file === 'claude' && claude) {
    if (req.method === 'GET') return void res.writeHead(204).end();
    // A paid call: only this page may ask. Another site cannot send JSON here without a preflight.
    if (req.method !== 'POST' || req.headers['content-type'] !== 'application/json') return void res.writeHead(415).end();
    try {
      let raw = '';
      req.setEncoding('utf8');
      for await (const chunk of req) if ((raw += chunk).length > 20_000) return void res.writeHead(413).end('too long');
      const { text, view } = JSON.parse(raw);
      if (typeof text !== 'string' || !Object.hasOwn(SCENES, view?.scene)) return void res.writeHead(400).end('bad question');
      const proposal = await claude.propose(text, view);
      return void res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(proposal));
    } catch (error) {
      return void res.writeHead(502).end(/** @type {Error} */ (error).message);
    }
  }
  if (!files.includes(file)) return void res.writeHead(404).end();
  const data = await readFile(new URL(file, import.meta.url));
  res.writeHead(200, { 'Content-Type': `${types[extname(file)]}; charset=utf-8`, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }).end(data);
});

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let claude = null;
  if (process.env.ANTHROPIC_API_KEY) claude = await llm().catch((error) => { console.log(`Claude is off: ${error.message}`); return null; });
  const port = Number(process.env.PORT ?? 8012);
  createPages(claude).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}/${claude ? '  (Claude can read the text too)' : ''}`));
}
