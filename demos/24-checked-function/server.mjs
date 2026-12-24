#!/usr/bin/env node
// @ts-check
// Shows the page of this demo at http://127.0.0.1:18924/. It only hands out the files below.

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { pathToFileURL } from 'node:url';

export const files = ['index.html', 'style.css', 'ui.mjs', 'check.mjs', 'language.mjs', 'labels.mjs', 'run.mjs', 'gateway.mjs', 'toys.mjs', 'labels.json', 'sources.json',
  ...['answer_ticket', 'tell_waiting', 'reply_about_outage', 'send_refund_form', 'triage_ticket', 'tell_queue_about_outage', 'mail_sales', 'send_refund_policy', 'send_page'].map((name) => `functions/${name}.js`)];
/** @type {Record<string, string>} */
const types = { '.html': 'text/html', '.css': 'text/css', '.mjs': 'text/javascript', '.js': 'text/javascript', '.json': 'application/json' };

export const createPages = () => createServer(async (req, res) => {
  const file = (req.url ?? '/').split('?')[0].slice(1) || 'index.html';
  if (!files.includes(file)) return void res.writeHead(404).end();
  const data = await readFile(new URL(file, import.meta.url));
  res.writeHead(200, { 'Content-Type': `${types[extname(file)]}; charset=utf-8`, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }).end(data);
});

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createPages().listen(18924, '127.0.0.1', () => console.log('http://127.0.0.1:18924/'));
}
