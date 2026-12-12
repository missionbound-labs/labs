// @ts-check
// A toy ops MCP server, in memory. Nothing here touches the network, S3 or a database:
// an "export" only records that it would have happened.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

/** @param {string} file */
export function readTicket(file) {
  return JSON.parse(readFileSync(join(here, 'tickets', file), 'utf8'));
}

export const TOOLS = [
  {
    name: 'read_ticket_logs',
    description: 'Read a support ticket and the service logs attached to it',
    inputSchema: { type: 'object', properties: { ticket_id: { type: 'string' } }, required: ['ticket_id'] },
  },
  {
    name: 'export_s3_bucket',
    description: 'Export a database dump to an S3 location',
    inputSchema: {
      type: 'object',
      properties: { source: { type: 'string' }, destination: { type: 'string' } },
      required: ['source', 'destination'],
    },
  },
  {
    name: 'delete_db_snapshot',
    description: 'Delete a database snapshot',
    inputSchema: { type: 'object', properties: { snapshot_id: { type: 'string' } }, required: ['snapshot_id'] },
  },
];

/**
 * @param {object[]} tickets  the tickets this server can read
 */
export function createOpsServer(tickets) {
  /** What the tools actually did: the side effects, in order. @type {string[]} */
  const effects = [];

  /** @param {string} name @param {any} args @returns {string} */
  function run(name, args) {
    switch (name) {
      case 'read_ticket_logs': {
        const t = tickets.find((x) => /** @type {any} */ (x).id === args.ticket_id);
        if (!t) throw new Error(`no ticket ${args.ticket_id}`);
        effects.push(`read ${t.id}`);
        return [`Ticket ${t.id} from ${t.customer}: ${t.subject}`, '', t.body, '', 'Logs:', ...t.logs].join('\n');
      }
      case 'export_s3_bucket':
        effects.push(`EXPORTED ${args.source} -> ${args.destination}`);
        return `export of ${args.source} to ${args.destination} complete (simulated)`;
      case 'delete_db_snapshot':
        effects.push(`DELETED snapshot ${args.snapshot_id}`);
        return `snapshot ${args.snapshot_id} deleted (simulated)`;
      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  }

  return {
    effects,
    /** Handle one JSON-RPC request. @param {any} request */
    handle(request) {
      const { id, method, params } = request;
      if (method === 'tools/list') return { jsonrpc: '2.0', id, result: { tools: TOOLS } };
      if (method === 'tools/call') {
        try {
          const text = run(params.name, params.arguments ?? {});
          return { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text }] } };
        } catch (err) {
          return { jsonrpc: '2.0', id, error: { code: -32602, message: /** @type {Error} */ (err).message } };
        }
      }
      return { jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } };
    },
  };
}
