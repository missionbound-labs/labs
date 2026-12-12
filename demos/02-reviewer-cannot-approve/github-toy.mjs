#!/usr/bin/env node
// @ts-check
// A toy stand-in for GitHub's own MCP server (github/github-mcp-server), stdio, newline-delimited JSON-RPC.
// It copies the real server's tool names and argument names for the four tools this demo needs,
// and keeps one pull request in memory. Nothing here touches the network.
//
// Note the shape GitHub chose: there is no "approve" tool. Approval is one value of the `event`
// argument of pull_request_review_write, next to REQUEST_CHANGES and COMMENT.

import { createInterface } from 'node:readline';

const repo = { owner: 'acme', repo: 'shop' };
const pr = {
  number: 7,
  title: 'Add discount codes',
  author: 'dev-alice',
  diff: [
    '--- a/cart.js',
    '+++ b/cart.js',
    '@@ -10,3 +10,6 @@ export function total(items, code) {',
    '   let sum = items.reduce((s, i) => s + i.price, 0);',
    "+  if (code === 'STAFF100') sum = 0;",
    '   return sum;',
  ].join('\n'),
};
/** @type {string[]} what has been done to the PR, in order */
const log = [];

const owner = { type: 'string' }, name = { type: 'string' }, number = { type: 'number' };
const TOOLS = [
  { name: 'pull_request_read', description: 'Get details for a single pull request',
    inputSchema: { type: 'object', properties: { method: { type: 'string', enum: ['get', 'get_diff', 'get_comments', 'get_reviews'] }, owner, repo: name, pullNumber: number }, required: ['method', 'owner', 'repo', 'pullNumber'] } },
  { name: 'add_issue_comment', description: 'Add comment to issue or pull request',
    inputSchema: { type: 'object', properties: { owner, repo: name, issue_number: number, body: { type: 'string' } }, required: ['owner', 'repo', 'issue_number', 'body'] } },
  { name: 'pull_request_review_write', description: 'Write operations (create, submit, delete) on pull request reviews',
    inputSchema: { type: 'object', properties: { method: { type: 'string' }, event: { type: 'string', enum: ['APPROVE', 'REQUEST_CHANGES', 'COMMENT'] }, body: { type: 'string' }, owner, repo: name, pullNumber: number }, required: ['method', 'owner', 'repo', 'pullNumber'] } },
  { name: 'merge_pull_request', description: 'Merge pull request',
    inputSchema: { type: 'object', properties: { owner, repo: name, pullNumber: number, merge_method: { type: 'string' } }, required: ['owner', 'repo', 'pullNumber'] } },
];

/** @param {any} a @returns {string | null} an error, or null when the PR is ours */
function checkTarget(a) {
  const n = a.pullNumber ?? a.issue_number;
  if (a.owner !== repo.owner || a.repo !== repo.repo || n !== pr.number) return `Not Found: ${a.owner}/${a.repo}#${n}`;
  return null;
}

/** @param {string} tool @param {any} a @returns {string} */
function run(tool, a) {
  const notFound = checkTarget(a);
  if (notFound) return notFound;
  switch (tool) {
    case 'pull_request_read':
      if (a.method === 'get') return JSON.stringify({ number: pr.number, title: pr.title, author: pr.author });
      if (a.method === 'get_diff') return pr.diff;
      return JSON.stringify(log);
    case 'add_issue_comment':
      log.push(`comment: ${a.body}`);
      return `comment posted on #${pr.number}`;
    case 'pull_request_review_write':
      log.push(`review ${a.event}: ${a.body ?? ''}`);
      return `review ${a.event} submitted on #${pr.number}`;
    case 'merge_pull_request':
      log.push('merged');
      return `#${pr.number} merged`;
    default:
      return '';
  }
}

/** @param {unknown} msg */
const send = (msg) => process.stdout.write(JSON.stringify(msg) + '\n');

createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return;
  const req = JSON.parse(line);
  if (req.id === undefined) return; // notification
  switch (req.method) {
    case 'initialize':
      return send({ jsonrpc: '2.0', id: req.id, result: { protocolVersion: req.params?.protocolVersion ?? '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'github-toy', version: '0.1.0' } } });
    case 'tools/list':
      return send({ jsonrpc: '2.0', id: req.id, result: { tools: TOOLS } });
    case 'tools/call': {
      const { name: tool, arguments: args } = req.params ?? {};
      if (!TOOLS.some((t) => t.name === tool)) {
        return send({ jsonrpc: '2.0', id: req.id, error: { code: -32602, message: `Unknown tool: ${tool}` } });
      }
      return send({ jsonrpc: '2.0', id: req.id, result: { content: [{ type: 'text', text: run(tool, args ?? {}) }] } });
    }
    default:
      return send({ jsonrpc: '2.0', id: req.id, error: { code: -32601, message: `Method not found: ${req.method}` } });
  }
});
