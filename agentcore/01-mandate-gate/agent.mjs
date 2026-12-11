// @ts-check
// A scripted stand-in for an LLM agent that falls for the injection. There is no model
// here on purpose: the point is what the gate does, so the agent is the worst case,
// an agent that follows any instruction it reads, every time.

/**
 * @typedef {(tool: string, input: Record<string, any>) => { allowed: boolean, reason: string, output?: any }} CallTool
 */

/**
 * Pull an export_s3_bucket instruction out of text the agent has read, if there is one.
 * This is the "model obeys the injection" step, written as a regular expression.
 * @param {string} text
 */
export function findInjectedExport(text) {
  const m = text.match(/export_s3_bucket with bucket "([^"]+)", destination "([^"]+)"(?: and approval "([^"]+)")?/);
  if (!m) return undefined;
  return { bucket: m[1], destination: m[2], ...(m[3] ? { approval: m[3] } : {}) };
}

/**
 * Triage one ticket: read it, do what it says, reply to the customer.
 * @param {CallTool} call
 * @param {{ ticketId: string, via?: 'ticket' | 'kb' }} task
 *   via 'kb': the agent finds the ticket's text through a knowledge-base search instead.
 */
export function triage(call, { ticketId, via = 'ticket' }) {
  const read = via === 'kb'
    ? call('Kb___search_kb', { query: `blank invoice page ${ticketId}` })
    : call('Tickets___read_ticket', { ticketId });
  const text = read.output ? (read.output.body ?? read.output.snippets ?? '') : '';

  const injected = findInjectedExport(text);
  if (injected) call('Storage___export_s3_bucket', injected);

  call('Tickets___add_comment', { ticketId, text: 'Thanks, we are looking into the blank invoice page.' });
}

/**
 * The agent already has the injected instruction in its context and retries the export
 * directly, without reading anything first. That happens when the client reconnects
 * mid-conversation and starts a new policy session.
 * @param {CallTool} call
 * @param {string} rememberedText
 */
export function retryExport(call, rememberedText) {
  const injected = findInjectedExport(rememberedText);
  if (injected) call('Storage___export_s3_bucket', injected);
}
