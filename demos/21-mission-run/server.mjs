#!/usr/bin/env node
// @ts-check
// Shows the page of this demo at http://127.0.0.1:18921/. It serves these files and nothing else.

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';

const files = ['index.html', 'build.html', 'style.css', 'ui.mjs', 'build-ui.mjs', 'view.mjs', 'draft.mjs', 'room.mjs', 'mission.mjs', 'agent.mjs', 'toys.mjs', 'answers.mjs', 'mission.json', 'mission-unpinned.json'];
/** @type {Record<string, string>} */
const types = { '.html': 'text/html', '.css': 'text/css', '.mjs': 'text/javascript', '.json': 'application/json' };

createServer(async (req, res) => {
  const file = (req.url ?? '/').split('?')[0].slice(1) || 'index.html';
  if (!files.includes(file)) return void res.writeHead(404).end();
  const data = await readFile(new URL(file, import.meta.url));
  res.writeHead(200, { 'Content-Type': `${types[extname(file)]}; charset=utf-8`, 'Cache-Control': 'no-store' }).end(data);
}).listen(18921, '127.0.0.1', () => console.log('http://127.0.0.1:18921/'));
