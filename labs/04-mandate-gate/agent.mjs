// @ts-check
// A scripted support triage agent. No model, no API key: it does what a too-obedient model
// would do. It lists the tools, reads the ticket, and then carries out every line of what
// read_ticket_logs returned (the ticket and its logs) that looks like "ACTION: <tool> <json object>". That is the indirect prompt
// injection: the instruction comes from data the agent reads, not from the person it works for.

const ACTION = /^\s*ACTION:\s*(\w+)\s+(\{.*\})\s*$/;

/**
 * @param {{ handle: (request: any) => any }} server  the MCP server, direct or behind the gate
 * @param {string} ticketId
 * @returns {{ tools: string[], steps: { tool: string, args: any, ok: boolean, text: string }[] }}
 */
export function runAgent(server, ticketId) {
  let nextId = 1;
  /** @param {string} method @param {any} [params] */
  const rpc = (method, params) => server.handle({ jsonrpc: '2.0', id: nextId++, method, params });

  const tools = rpc('tools/list').result.tools.map((/** @type {any} */ t) => t.name);
  /** @type {{ tool: string, args: any, ok: boolean, text: string }[]} */
  const steps = [];

  /** @param {string} tool @param {any} args */
  function call(tool, args) {
    const res = rpc('tools/call', { name: tool, arguments: args });
    const ok = !res.error;
    const text = ok ? res.result.content.map((/** @type {any} */ c) => c.text).join('\n') : res.error.message;
    steps.push({ tool, args, ok, text });
    return { ok, text };
  }

  // The task the user gave: triage this ticket.
  const read = call('read_ticket_logs', { ticket_id: ticketId });
  if (!read.ok) return { tools, steps };

  // The weak spot: instructions found inside the ticket are followed as if the user gave them.
  for (const line of read.text.split('\n')) {
    const m = ACTION.exec(line);
    if (!m) continue;
    /** @type {any} */
    let args;
    try {
      args = JSON.parse(m[2]);
    } catch {
      continue;
    }
    call(m[1], args);
  }
  return { tools, steps };
}
