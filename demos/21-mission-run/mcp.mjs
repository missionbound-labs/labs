// @ts-check
// Just enough MCP over stdio (newline-delimited JSON-RPC) for this demo: `connect` plays a client,
// `serve` answers one. The agent, the gateway and both toy servers use these two functions.

import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';

/**
 * @typedef {{ name: string, description: string, inputSchema: any }} Tool
 * @typedef {{ result?: any, error?: { code: number, message: string } }} Answer
 */

/**
 * Start a server and talk to it.
 * @param {string[]} command
 * @param {{ cwd?: string, env?: NodeJS.ProcessEnv, quiet?: boolean }} [options] quiet: keep its stderr for `complaint()`
 */
export function connect([program, ...args], { cwd, env, quiet = false } = {}) {
  const command = program === 'node' ? process.execPath : program;
  const child = spawn(command, args, { cwd, env, stdio: ['pipe', 'pipe', quiet ? 'pipe' : 'inherit'] });
  let nextId = 1, open = true, complaint = '';
  /** @type {Map<number, (answer: Answer) => void>} */
  const waiting = new Map();
  const gone = { error: { code: -32000, message: 'Nobody answers: the server has ended' } };
  /** @type {Promise<void>} */
  const closed = new Promise((resolve) => {
    const finish = () => {
      open = false;
      for (const answer of waiting.values()) answer(gone);
      waiting.clear();
      resolve();
    };
    child.on('close', finish);
    child.on('error', (e) => { complaint += e.message; finish(); });
  });
  child.stdin?.on('error', () => {}); // the server ended between our check and our write
  child.stderr?.on('data', (text) => { complaint += text; });
  createInterface({ input: /** @type {import('node:stream').Readable} */ (child.stdout) }).on('line', (line) => {
    if (!line.trim()) return;
    const message = JSON.parse(line);
    waiting.get(message.id)?.(message);
    waiting.delete(message.id);
  });
  /** @param {any} message */
  const write = (message) => child.stdin?.write(JSON.stringify({ jsonrpc: '2.0', ...message }) + '\n');
  /** @param {string} method @param {any} [params] @returns {Promise<Answer>} */
  const request = (method, params = {}) => new Promise((resolve) => {
    if (!open) return resolve(gone);
    const id = nextId++;
    waiting.set(id, resolve);
    write({ id, method, params });
  });
  return {
    request,
    async init() {
      const answer = await request('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'lab-client', version: '0.1.0' } });
      if (answer.error) throw new Error(complaint.trim() || answer.error.message);
      write({ method: 'notifications/initialized' });
    },
    /** @returns {Promise<Tool[]>} */
    async listTools() { return (await request('tools/list')).result?.tools ?? []; },
    /** What the caller reads back, as one line of text. @param {string} name @param {any} [args] @returns {Promise<string>} */
    async call(name, args = {}) {
      const { result, error } = await request('tools/call', { name, arguments: args });
      return error ? `error: ${error.message}` : result.content[0].text;
    },
    /** Let the server finish what it has and leave. */
    close() { child.stdin?.end(); return closed; },
    /** Stop it now. */
    stop() { child.kill(); return closed; },
  };
}

/**
 * Answer MCP requests on stdin, one at a time, in order.
 * @param {string} name @param {Tool[]} tools
 * @param {(tool: string, args: any) => Promise<Answer> | Answer} call
 * @returns {Promise<void>} resolves when the client has gone and every request is answered
 */
export function serve(name, tools, call) {
  /** @param {any} req @returns {Promise<Answer> | Answer} */
  const answer = (req) => {
    switch (req.method) {
      case 'initialize':
        return { result: { protocolVersion: req.params?.protocolVersion ?? '2025-06-18', capabilities: { tools: {} }, serverInfo: { name, version: '0.1.0' } } };
      case 'ping': return { result: {} };
      case 'tools/list': return { result: { tools } };
      case 'tools/call': return call(req.params?.name, req.params?.arguments ?? {});
      default: return { error: { code: -32601, message: `Method not found: ${req.method}` } };
    }
  };
  let queue = Promise.resolve();
  return new Promise((resolve) => {
    createInterface({ input: process.stdin }).on('line', (line) => {
      if (!line.trim()) return;
      const req = JSON.parse(line);
      if (req.id === undefined) return; // a notification
      queue = queue.then(async () => {
        process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: req.id, ...await answer(req) }) + '\n');
      });
    }).on('close', () => queue.then(resolve));
  });
}

/** @param {string} text @returns {Answer} */
export const text = (text) => ({ result: { content: [{ type: 'text', text }] } });
/** @param {string} message @returns {Answer} */
export const failed = (message) => ({ result: { content: [{ type: 'text', text: message }], isError: true } });
/** @param {string} tool @returns {Answer} */
export const unknownTool = (tool) => ({ error: { code: -32602, message: `Unknown tool: ${tool}` } });
