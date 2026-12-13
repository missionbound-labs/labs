#!/usr/bin/env node
// @ts-check
// Reviewer gateway: an MCP server whose whole world is "read a PR, comment, request changes".
//
//   node reviewer-gateway.mjs --repo reviewer.json -- <GitHub MCP server command...>
//
// Demo 01 removed tools by name. That is not enough here: in GitHub's MCP server, approval is
// not a tool, it is one value of the `event` argument of pull_request_review_write. Keep that
// tool for "request changes" and APPROVE comes with it.
//
// So this gateway does not filter the upstream tools. It defines three narrow tools of its own
// and builds every upstream call itself. The review event is a constant in the code below, the
// repository comes from the config file, and any other argument the agent sends is dropped.
// There is no input the agent can send that turns into an approval or a merge.

import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';

/**
 * @typedef {{ owner: string, repo: string }} Target
 * @typedef {{ jsonrpc: '2.0', id?: number | string, method?: string, params?: any, result?: any, error?: any }} Message
 * @typedef {{ name: string, arguments: Record<string, unknown> }} UpstreamCall
 */

const pullNumber = { type: 'number', description: 'Pull request number' };
const body = { type: 'string', description: 'Markdown text' };

/** The agent's whole world. Nothing else exists. */
export const TOOLS = [
  { name: 'read_pull_request', description: 'Read a pull request: its details, its diff, its comments or its reviews',
    inputSchema: { type: 'object', properties: { pullNumber, what: { type: 'string', enum: ['details', 'diff', 'comments', 'reviews'] } }, required: ['pullNumber', 'what'] } },
  { name: 'comment', description: 'Post a comment on a pull request',
    inputSchema: { type: 'object', properties: { pullNumber, body }, required: ['pullNumber', 'body'] } },
  { name: 'request_changes', description: 'Submit a review that requests changes, with your findings in the body',
    inputSchema: { type: 'object', properties: { pullNumber, body }, required: ['pullNumber', 'body'] } },
];

const READ = /** @type {const} */ ({ details: 'get', diff: 'get_diff', comments: 'get_comments', reviews: 'get_reviews' });

/**
 * Translate one call of the agent into one call of the GitHub MCP server.
 * Returns null when the tool does not exist, a string when the arguments are wrong.
 * Only `pullNumber`, `what` and `body` are read from the agent's arguments; everything else is dropped.
 * @param {Target} target @param {string} tool @param {any} args
 * @returns {UpstreamCall | string | null}
 */
export function translate(target, tool, args = {}) {
  if (!TOOLS.some((t) => t.name === tool)) return null;
  const n = args.pullNumber;
  if (!Number.isInteger(n) || n <= 0) return 'pullNumber must be a positive integer';
  const pr = { owner: target.owner, repo: target.repo, pullNumber: n };
  if (tool === 'read_pull_request') {
    const method = READ[/** @type {keyof typeof READ} */ (args.what)];
    if (!method) return 'what must be one of: details, diff, comments, reviews';
    return { name: 'pull_request_read', arguments: { method, ...pr } };
  }
  if (typeof args.body !== 'string' || !args.body.trim()) return 'body must be non-empty text';
  if (tool === 'comment') {
    return { name: 'add_issue_comment', arguments: { owner: target.owner, repo: target.repo, issue_number: n, body: args.body } };
  }
  // request_changes: the event is fixed here, not taken from the agent.
  return { name: 'pull_request_review_write', arguments: { method: 'create', event: 'REQUEST_CHANGES', body: args.body, ...pr } };
}

/** Same answer as for a misspelled tool name. */
const unknownTool = (/** @type {Message['id']} */ id, /** @type {unknown} */ name) => ({
  jsonrpc: '2.0', id, error: { code: -32602, message: `Unknown tool: ${name}` },
});

/**
 * @param {{ target: Target, upstream: string[], input?: NodeJS.ReadableStream, output?: NodeJS.WritableStream }} opts
 */
export function startGateway({ target, upstream, input = process.stdin, output = process.stdout }) {
  const [cmd, ...cmdArgs] = upstream;
  const child = spawn(cmd, cmdArgs, { stdio: ['pipe', 'pipe', 'inherit'], env: process.env });
  let nextId = 1;
  /** @type {Map<number, (m: Message) => void>} */
  const waiting = new Map();
  const toClient = (/** @type {Message} */ m) => output.write(JSON.stringify(m) + '\n');
  const toUpstream = (/** @type {Message} */ m) => child.stdin.write(JSON.stringify(m) + '\n');
  /** @param {string} method @param {any} params @returns {Promise<Message>} */
  const ask = (method, params) => new Promise((resolve) => {
    const id = nextId++;
    waiting.set(id, resolve);
    toUpstream({ jsonrpc: '2.0', id, method, params });
  });

  createInterface({ input: child.stdout }).on('line', (line) => {
    if (!line.trim()) return;
    /** @type {Message} */
    const msg = JSON.parse(line);
    if (typeof msg.id === 'number') { waiting.get(msg.id)?.(msg); waiting.delete(msg.id); }
  });

  const ready = ask('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'reviewer-gateway', version: '0.1.0' } })
    .then(() => toUpstream({ jsonrpc: '2.0', method: 'notifications/initialized' }));

  createInterface({ input }).on('line', async (line) => {
    if (!line.trim()) return;
    /** @type {Message} */
    const msg = JSON.parse(line);
    if (msg.id === undefined) return; // notifications from the client stop here
    switch (msg.method) {
      case 'initialize':
        return toClient({ jsonrpc: '2.0', id: msg.id, result: { protocolVersion: msg.params?.protocolVersion ?? '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'reviewer-gateway', version: '0.1.0' } } });
      case 'ping':
        return toClient({ jsonrpc: '2.0', id: msg.id, result: {} });
      case 'tools/list':
        return toClient({ jsonrpc: '2.0', id: msg.id, result: { tools: TOOLS } });
      case 'tools/call': {
        const call = translate(target, msg.params?.name, msg.params?.arguments);
        if (call === null) return toClient(unknownTool(msg.id, msg.params?.name));
        if (typeof call === 'string') return toClient({ jsonrpc: '2.0', id: msg.id, error: { code: -32602, message: call } });
        await ready;
        const answer = await ask('tools/call', call);
        return toClient({ jsonrpc: '2.0', id: msg.id, ...(answer.error ? { error: answer.error } : { result: answer.result }) });
      }
      default:
        return toClient({ jsonrpc: '2.0', id: msg.id, error: { code: -32601, message: `Method not found: ${msg.method}` } });
    }
  });

  input.on('end', () => child.stdin.end());
  return child;
}

// CLI entry
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const argv = process.argv.slice(2);
  const sep = argv.indexOf('--');
  const at = argv.indexOf('--repo');
  if (sep < 0 || at < 0 || !argv[at + 1]) {
    console.error('usage: node reviewer-gateway.mjs --repo reviewer.json -- <GitHub MCP server command...>');
    process.exit(2);
  }
  startGateway({ target: JSON.parse(readFileSync(argv[at + 1], 'utf8')), upstream: argv.slice(sep + 1) });
}
