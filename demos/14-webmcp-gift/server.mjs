#!/usr/bin/env node
// @ts-check
// Shows the page of this demo at http://127.0.0.1:8914/ (PORT=9000 picks another port).
// It only hands out the files below.

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { pathToFileURL } from 'node:url';

export const files = ['index.html', 'style.css', 'ui.mjs', 'experiment.mjs', 'browser.mjs', 'frame.html', 'frame.mjs', 'vendor/polyfill.js', 'vendor/LICENSE'];
/** @type {Record<string, string>} */
const types = { '.html': 'text/html', '.css': 'text/css', '.mjs': 'text/javascript', '.js': 'text/javascript', '': 'text/plain' };

export const createPages = () => createServer(async (req, res) => {
  const port = req.socket.localPort;
  if (![`127.0.0.1:${port}`, `localhost:${port}`].includes(req.headers.host ?? '')) return void res.writeHead(403).end();
  const file = (req.url ?? '/').split('?')[0].slice(1) || 'index.html';
  if (req.method !== 'GET' || !files.includes(file)) return void res.writeHead(404).end();
  const data = await readFile(new URL(file, import.meta.url));
  res.writeHead(200, {
    'Content-Type': `${types[extname(file)]}; charset=utf-8`, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'",
  }).end(data);
});

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const app = createPages();
  app.listen(Number(process.env.PORT ?? 8914), '127.0.0.1', () => {
    console.log(`http://127.0.0.1:${/** @type {import('node:net').AddressInfo} */ (app.address()).port}/`);
  });
}
