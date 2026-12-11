// @ts-check
// A local model of the two policies in policies/, for running the lab without AWS.
// It is not AgentCore: it reproduces only what the lab is about, that the budget is kept per
// policy session and the caller names the session.

import { LIMIT } from './lib.mjs';

const WINDOW_MS = 60 * 60 * 1000; // "formerly within 1h"

export function createPolicyEngine() {
  /** Permitted refunds per session id: what the Gateway records as response events. */
  /** @type {Map<string, { amount: number, at: number }[]>} */
  const history = new Map();

  /**
   * @param {string} sessionId the value of the session header, chosen by the caller
   * @param {number} amount
   * @param {number} [now]
   * @returns {{ verdict: 'allowed' | 'denied', text: string }}
   */
  function call(sessionId, amount, now = Date.now()) {
    if (!sessionId) throw new Error('a session id is required when the engine has a temporal policy');
    // Rule 1 (refund-limit.cedar): permit only if amount < LIMIT. No permit means denied.
    if (!(amount < LIMIT)) return { verdict: 'denied', text: `no permit applies: ${amount} is not under ${LIMIT}` };
    // Rule 2 (session-budget.dw): forbid if this session's earlier refunds plus this one exceed LIMIT.
    const events = (history.get(sessionId) ?? []).filter((e) => now - e.at <= WINDOW_MS);
    const total = events.reduce((sum, e) => sum + e.amount, 0);
    if (total + amount > LIMIT) {
      return { verdict: 'denied', text: `forbid: this session already refunded ${total}, ${total + amount} > ${LIMIT}` };
    }
    events.push({ amount, at: now });
    history.set(sessionId, events);
    return { verdict: 'allowed', text: `refunded ${amount} (this session: ${total + amount})` };
  }

  return { call };
}
