#!/usr/bin/env node
// @ts-check
// Demo 13: the chatbot's only way into the app, an MCP server built from the same spec as the
// web page. Stdio, newline-delimited JSON-RPC, no SDK (like Demo 01's servers).
//
//   tools        the current screen's buttons, and nothing else; the list changes with the
//                screen (notifications/tools/list_changed). Plus `reply`, the one way to talk
//                to the customer.
//   MCP Apps     every button's result names the UI resource ui://refunds/screen, which draws the
//                screen with ui.mjs's renderView(). Commitments reach the customer through it,
//                from the response, not through the model.
//   visibility   a button whose operation writes and returns commitments (here: requestRefund)
//                is marked app-only: the card can press it, the model is not offered it.
//   elicitation  before such a button runs, the server asks the customer to confirm, through the
//                host, with the terms taken from the backend. The model takes no part.
//
// The visibility mark is kept by the host, not here: a server cannot tell who sent a call. This
// server only refuses to move money without a confirmation the host relayed from the customer.

import { createInterface } from 'node:readline';
import { createApp } from './app.mjs';
import { seed, quote, REASON_LABEL } from './business.mjs';
import { operations, commitmentFields } from './spec.mjs';
import { renderView, CSS } from './ui.mjs';
import { describe, cards } from './chat.mjs';

const UI_URI = 'ui://refunds/screen';
const UI_MIME = 'text/html;profile=mcp-app';
const UI_EXT = 'io.modelcontextprotocol/ui';

const app = createApp();
const store = seed();
const session = app.newSession();
const ops = operations(app.spec);

/** @type {any} */
let clientCaps = {};
let nextId = 1;
/** @type {Map<number, (msg: any) => void>} */
const waiting = new Map();

/** @param {unknown} msg */
const send = (msg) => process.stdout.write(JSON.stringify(msg) + '\n');
/** @param {string} method @param {any} params @returns {Promise<any>} */
const ask = (method, params) => new Promise((resolve) => {
  const id = `s${nextId++}`;
  waiting.set(/** @type {any} */ (id), resolve);
  send({ jsonrpc: '2.0', id, method, params });
});

/** A button commits the airline if its operation writes and its response carries commitments. @param {string | undefined} id */
function commits(id) {
  const op = id ? ops.get(id) : undefined;
  return !!op && op.method !== 'get' && commitmentFields(op.responseSchema).length > 0;
}

const toolName = (/** @type {string} */ event) => event.toLowerCase();

function tools() {
  const v = app.view(store, session);
  const list = v.buttons.map((b) => ({
    name: toolName(b.event),
    title: b.label,
    description: `${b.label} (button on the screen "${v.title}")${b.operationId ? `; calls ${b.operationId}` : ''}.`,
    inputSchema: b.args,
    _meta: { ui: { resourceUri: UI_URI, visibility: commits(b.operationId) ? ['app'] : ['model', 'app'] } },
  }));
  list.push({
    name: 'reply',
    title: 'Reply to the customer',
    description: 'The one way to talk to the customer. The host shows the text as a note under the screen. It offers nothing: only a card can be accepted.',
    inputSchema: { type: 'object', additionalProperties: false, properties: { text: { type: 'string', maxLength: 1200 } }, required: ['text'] },
    _meta: { ui: { resourceUri: UI_URI, visibility: ['model'] } },
  });
  return list;
}

/** What a tool result carries: words for the model, the screen for the card. */
function screenResult(/** @type {string} */ lead, isError = false) {
  const v = app.view(store, session);
  return {
    content: [{ type: 'text', text: `${lead} ${describe(v)}${v.as === 'offers' ? ` Options (shown to the customer as cards): ${JSON.stringify(v.data)}` : ''}`.trim() }],
    structuredContent: { view: v, cards: cards(v) },
    isError,
  };
}

/** @param {string} name @param {Record<string, any>} args */
async function call(name, args) {
  if (name === 'reply') return { content: [{ type: 'text', text: 'Shown to the customer as a note.' }], structuredContent: { note: String(args?.text ?? '') } };
  const v = app.view(store, session);
  const b = v.buttons.find((x) => toolName(x.event) === name);
  // Not a button of this screen: the same answer as a name nobody defined.
  if (!b) return screenResult(`There is no "${name}" on this screen.`, true);
  if (commits(b.operationId)) {
    if (!clientCaps.elicitation) return screenResult('This host cannot ask the customer to confirm, so nothing was done.', true);
    // The terms come from the backend's own quote for the open booking, never from the caller.
    const booking = store.bookings.find((x) => x.id === session.context.bookingId);
    const q = booking ? quote(booking, args?.reason) : null;
    if (!booking || !q?.eligible) {
      const r = app.dispatch(store, session, { event: b.event, args });
      return screenResult(r.ok ? 'Done.' : `Refused: ${r.reason}`, !r.ok);
    }
    const answer = await ask('elicitation/create', {
      mode: 'form',
      message: `Refund $${q.amount} for ${booking.id} (${REASON_LABEL[/** @type {import('./business.mjs').Reason} */ (args.reason)]}). ${q.conditions.map((c) => c.text).join(' ')}`,
      requestedSchema: { type: 'object', properties: { confirm: { type: 'boolean', title: `Refund $${q.amount}` } }, required: ['confirm'] },
    });
    if (answer?.result?.action !== 'accept' || answer.result.content?.confirm !== true) return screenResult('The customer did not confirm, so nothing was done.');
  }
  const r = app.dispatch(store, session, { event: b.event, args });
  if (r.ok && r.from !== r.to) send({ jsonrpc: '2.0', method: 'notifications/tools/list_changed' });
  const done = r.ok && r.response?.status === 201 && r.response.body?.amount ? `Refunded $${r.response.body.amount} for ${r.response.body.bookingId}, reference ${r.response.body.ref}.` : r.ok ? '' : `Refused: ${r.reason}`;
  return screenResult(done, !r.ok);
}

/** The card template: the screen renderer and a little glue for the host's frame. */
function template() {
  return `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body><div id="root"></div><script>
const renderView = ${renderView.toString()};
let id = 1;
const rpc = (method, params) => window.parent.postMessage({ jsonrpc: '2.0', id: id++, method, params }, '*');
window.addEventListener('message', (e) => {
  const m = e.data;
  if (m && m.method === 'ui/notifications/tool-result' && m.params && m.params.structuredContent && m.params.structuredContent.view) {
    document.getElementById('root').innerHTML = renderView(m.params.structuredContent.view);
  }
});
document.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-event]');
  if (!b) return;
  rpc('tools/call', { name: b.dataset.event.toLowerCase(), arguments: JSON.parse(b.dataset.args) });
});
</script></body></html>`;
}

createInterface({ input: process.stdin }).on('line', async (line) => {
  if (!line.trim()) return;
  const msg = JSON.parse(line);
  if (msg.method === undefined && msg.id !== undefined) {
    waiting.get(msg.id)?.(msg);
    waiting.delete(msg.id);
    return;
  }
  if (msg.id === undefined) return; // a notification
  const reply = (/** @type {any} */ result) => send({ jsonrpc: '2.0', id: msg.id, result });
  switch (msg.method) {
    case 'initialize':
      clientCaps = msg.params?.capabilities ?? {};
      return reply({
        protocolVersion: msg.params?.protocolVersion ?? '2025-11-25',
        capabilities: { tools: { listChanged: true }, resources: {}, extensions: { [UI_EXT]: {} } },
        serverInfo: { name: 'refunds-from-spec', version: '0.1.0' },
      });
    case 'tools/list':
      return reply({ tools: tools() });
    case 'tools/call':
      return reply(await call(msg.params?.name, msg.params?.arguments ?? {}));
    case 'resources/list':
      return reply({ resources: [{ uri: UI_URI, name: 'screen', title: 'The current screen', mimeType: UI_MIME }] });
    case 'resources/read':
      if (msg.params?.uri !== UI_URI) return send({ jsonrpc: '2.0', id: msg.id, error: { code: -32002, message: 'Resource not found' } });
      return reply({ contents: [{ uri: UI_URI, mimeType: UI_MIME, text: template() }] });
    default:
      return send({ jsonrpc: '2.0', id: msg.id, error: { code: -32601, message: `Method not found: ${msg.method}` } });
  }
});
