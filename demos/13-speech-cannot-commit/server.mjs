#!/usr/bin/env node
// @ts-check
// Demo 13 in the browser.
//   /      the page of the site: write the bot's answer and compare two chats. Files, handed out.
//   /app   the web face. Nothing here is written for this app: it is renderView() of the current
//          screen, and a click is a button press sent to dispatch(). The chat's cards are drawn
//          by the same renderView(), from the MCP server's UI resource.
//   node server.mjs, then open http://localhost:8013  (PORT=... to change the port)

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createApp } from './app.mjs';
import { seed } from './business.mjs';
import { loadSpec } from './spec-file.mjs';
import { renderView, CSS } from './ui.mjs';

/** What the page of the site needs, and nothing else is handed out. */
export const files = ['index.html', 'style.css', 'page.mjs', 'words.mjs', 'app.mjs', 'spec.mjs', 'business.mjs', 'chat.mjs', 'speech.mjs', 'screens.mjs',
  'spec/operations.openapi.json', 'spec/screens.statechart.json'];
/** @type {Record<string, string>} */
const types = { '.html': 'text/html', '.css': 'text/css', '.mjs': 'text/javascript', '.json': 'application/json' };

const app = createApp(loadSpec());
let store = seed();
let session = app.newSession();
let last = '';

function page() {
  const v = app.view(store, session);
  const refunds = store.refunds.map((r) => `<li>${r.ref}: $${r.amount} for ${r.bookingId} (${r.reason})</li>`).join('') || '<li>none yet</li>';
  return `<!doctype html><html><head><meta charset="utf-8"><title>Demo 13: refunds from one spec</title><style>${CSS}
.last{background:#fff;border-left:4px solid #888;padding:6px 10px;margin:8px 0}</style></head><body>
<p>This page is drawn from <code>spec/screens.statechart.json</code> and <code>spec/operations.openapi.json</code>. Green cards are fields the spec marks <code>x-commitment</code>.</p>
${last ? `<p class="last">${last.replace(/</g, '&lt;')}</p>` : ''}
${renderView(v)}
<h3 style="margin-top:20px">Refunds paid</h3><ul>${refunds}</ul><p><a href="/reset">Start again</a></p>
<script>
document.addEventListener('click', async (e) => {
  const b = e.target.closest('button[data-event]');
  if (!b) return;
  const args = JSON.parse(b.dataset.args);
  const box = document.querySelector('textarea[data-arg]');
  if (b.classList.contains('with-text') && box) args[box.dataset.arg] = box.value;
  if (b.classList.contains('commit') && !confirm(b.closest('.card').innerText.replace(/\\n+/g, '\\n'))) return;
  await fetch('/press', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ event: b.dataset.event, args }) });
  location.reload();
});
</script></body></html>`;
}

export const createPages = () => createServer(async (req, res) => {
  if (req.method === 'POST' && req.url === '/press') {
    let body = '';
    for await (const chunk of req) body += chunk;
    /** @type {any} */
    let call;
    try {
      call = JSON.parse(body);
      if (typeof call?.event !== 'string') throw new Error('no event');
    } catch {
      res.writeHead(400).end('bad json');
      return;
    }
    const r = app.dispatch(store, session, { event: String(call.event), args: call.args ?? {} });
    last = r.ok
      ? r.response?.body?.amount ? `Refunded $${r.response.body.amount} for ${r.response.body.bookingId}, reference ${r.response.body.ref}.` : ''
      : `Refused (${r.code}): ${r.reason}`;
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(r));
    return;
  }
  if (req.url === '/reset') {
    store = seed();
    session = app.newSession();
    last = '';
    res.writeHead(302, { location: '/app' }).end();
    return;
  }
  if (req.url === '/app') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(page());
    return;
  }
  const file = (req.url ?? '/').split('?')[0].slice(1) || 'index.html';
  if (files.includes(file)) {
    const data = await readFile(new URL(file, import.meta.url));
    res.writeHead(200, { 'content-type': `${types[extname(file)]}; charset=utf-8`, 'cache-control': 'no-store' }).end(data);
    return;
  }
  res.writeHead(404).end('not found');
});

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? 8013);
  createPages().listen(port, '127.0.0.1', () => console.log(`Demo 13: http://localhost:${port}\nThe app's web face: http://localhost:${port}/app`));
}
