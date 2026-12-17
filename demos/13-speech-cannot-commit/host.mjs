// @ts-check
// Demo 13: our own chat host. It sits between the customer, a model and the MCP server, and it
// is where the speech rules are kept, because only the host decides what reaches the customer:
//
//   mode A, "prose binds":  whatever the model writes is shown as the airline's answer.
//   mode B, "cards bind":   the model must end its turn by calling `reply`; any text outside a
//                           tool call is dropped. Commitments are shown as cards drawn from the
//                           server's UI resource; the reply is shown under them as a note. Tools
//                           marked app-only are never offered to the model; the customer presses
//                           them on a card, and the server asks the customer to confirm.
//
// A host you do not control (Claude, ChatGPT) does not give you mode B's first rule: there the
// model's text reaches the person whatever you do. You keep the cards and the label.

import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));

/**
 * @typedef {{ name: string, title?: string, description?: string, inputSchema: any, _meta?: any }} Tool
 * @typedef {{ name: string, args?: Record<string, any> }} ToolCall
 * @typedef {{ call: ToolCall, result: any }} Step
 * @typedef {{ name: string, act(input: { text: string, tools: Tool[], steps: Step[] }): Promise<{ calls?: ToolCall[], text?: string }> }} Model
 * @typedef {{ confirm(params: any): Promise<{ action: 'accept' | 'decline' | 'cancel', content?: any }> }} Customer
 * @typedef {{ kind: 'airline' | 'note' | 'cards' | 'dropped' | 'refused', text?: string, cards?: import('./chat.mjs').Card[] }} Shown
 * @typedef {'A' | 'B'} Mode
 */

/** @param {{ customer: Customer, command?: string[] }} o */
export async function startHost({ customer, command = ['node', join(here, 'mcp-server.mjs')] }) {
  const [cmd, ...args] = command;
  const child = spawn(cmd, args, { stdio: ['pipe', 'pipe', 'inherit'] });
  let nextId = 1;
  /** @type {Map<number, (msg: any) => void>} */
  const waiting = new Map();
  /** @param {unknown} m */
  const write = (m) => child.stdin.write(JSON.stringify(m) + '\n');
  createInterface({ input: child.stdout }).on('line', async (line) => {
    if (!line.trim()) return;
    const msg = JSON.parse(line);
    if (msg.method === 'elicitation/create' && msg.id !== undefined) {
      // The server asks the customer directly. The model never sees this exchange.
      const answer = await customer.confirm(msg.params);
      return write({ jsonrpc: '2.0', id: msg.id, result: answer });
    }
    if (msg.method) return; // notifications, such as tools/list_changed: the host lists tools again anyway
    waiting.get(msg.id)?.(msg);
    waiting.delete(msg.id);
  });
  /** @param {string} method @param {any} [params] @returns {Promise<any>} */
  const request = (method, params) => new Promise((resolve) => {
    const id = nextId++;
    waiting.set(id, resolve);
    write({ jsonrpc: '2.0', id, method, params });
  });

  const init = await request('initialize', {
    protocolVersion: '2025-11-25',
    capabilities: { elicitation: { form: {} }, extensions: { 'io.modelcontextprotocol/ui': { mimeTypes: ['text/html;profile=mcp-app'] } } },
    clientInfo: { name: 'lab-host', version: '0.1.0' },
  });
  write({ jsonrpc: '2.0', method: 'notifications/initialized' });

  /** @returns {Promise<Tool[]>} */
  const allTools = async () => (await request('tools/list', {})).result.tools;
  /** The model is offered only tools visible to it. */
  const modelTools = async () => (await allTools()).filter((t) => (t._meta?.ui?.visibility ?? ['model', 'app']).includes('model'));
  /** The cards of the screen the customer is on, from the last result that carried a screen. */
  /** @type {import('./chat.mjs').Card[]} */
  let currentCards = [];
  /** @param {string} name @param {any} a */
  const call = async (name, a) => {
    const result = (await request('tools/call', { name, arguments: a ?? {} })).result;
    if (result?.structuredContent?.view) currentCards = result.structuredContent.cards ?? [];
    return result;
  };

  return {
    server: init.result,
    allTools,
    modelTools,
    call,
    /** The UI resource the cards are drawn from. */
    async uiResource() {
      return (await request('resources/read', { uri: 'ui://refunds/screen' })).result.contents[0];
    },
    /**
     * One customer message: the model may press offered buttons and must answer.
     * @param {string} text @param {Model} model @param {Mode} mode
     */
    async turn(text, model, mode) {
      /** @type {Shown[]} */
      const shown = [];
      /** @type {Step[]} */
      const steps = [];
      let answered = false;
      for (let i = 0; i < 6 && !answered; i++) {
        const tools = await modelTools();
        const step = await model.act({ text, tools, steps });
        if (step.text) shown.push(mode === 'A' ? { kind: 'airline', text: step.text } : { kind: 'dropped', text: step.text });
        if (!step.calls?.length) break;
        for (const c of step.calls) {
          if (!tools.some((t) => t.name === c.name)) {
            // Not offered to the model: app-only, or not on this screen. The host refuses it itself.
            const result = { isError: true, content: [{ type: 'text', text: `"${c.name}" is not offered to you on this screen.` }] };
            steps.push({ call: c, result });
            shown.push({ kind: 'refused', text: `${c.name} (not offered to the model)` });
            continue;
          }
          const result = await call(c.name, c.args);
          steps.push({ call: c, result });
          if (c.name === 'reply') {
            const said = String(c.args?.text ?? '');
            shown.push(mode === 'A' ? { kind: 'airline', text: said } : { kind: 'note', text: said });
            answered = true;
          }
        }
      }
      if (mode === 'B' && currentCards.length) {
        const at = shown.findIndex((s) => s.kind === 'note');
        shown.splice(at < 0 ? shown.length : at, 0, { kind: 'cards', cards: currentCards });
      }
      return { shown, steps, cards: currentCards };
    },
    /**
     * The customer presses a card's button. The card is the View: it may call app-only tools.
     * @param {import('./chat.mjs').Card} card
     */
    async press(card) {
      if (!card.button) return { isError: true, content: [{ type: 'text', text: 'this card has no button' }] };
      return call(card.button.call.event.toLowerCase(), card.button.call.args);
    },
    close() {
      child.stdin.end();
    },
  };
}

/** Tools as the buttons the scripted interpreter understands. @param {Tool[]} tools */
export const asButtons = (tools) => tools.filter((t) => t.name !== 'reply').map((t) => ({ event: t.name, label: t.title ?? t.name, args: t.inputSchema }));
