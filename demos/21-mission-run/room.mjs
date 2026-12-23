// @ts-check
// The page's two runs, with no processes: the same rules (mission.mjs), the same toy servers (toys.mjs)
// and the same script (agent.mjs) as in the terminal, called directly. Nothing here knows about the screen.

import { lineOf, unknownTool } from './answers.mjs';
import { openRun } from './mission.mjs';
import { ci, ciTools, github, githubTools } from './toys.mjs';

/**
 * @typedef {import('./mission.mjs').Mission} Mission
 * @typedef {{ by: number, pr: number, did: string }} Written by: the run that wrote it
 * @typedef {{ tool: string, args: any, answer: string, stopped: boolean, ok: boolean }} Call
 *   stopped: the gateway answered, and nothing left the run
 * @typedef {{ name: string, value: string } & ({ by: 'mission' | 'launcher' } | { by: 'agent', type: string, one_of?: string[] })} Part
 *   one argument of a tool, and who gives its value
 */

const servers = { github: githubTools, ci: ciTools };

/**
 * Two runs over one repository.
 * @param {{ mission: Mission | null, note: boolean }} settings mission: null gives the agent the servers' own tools
 */
export function openRoom({ mission, note }) {
  /** @type {Written[]} */
  const written = [];
  return { written, runs: [7, 8].map((pr) => openOne(pr, mission, note, written)) };
}

/**
 * What there is to say about the calls so far. The page words it; which of these holds is decided here.
 * @param {ReturnType<typeof openRoom>} room
 * @param {{ byHand: Set<Written>, scripted: boolean }} who byHand: what the visitor wrote; scripted: the scripts have run
 * @returns {{ what: 'nothing' | 'script-crossed' | 'hand-crossed' | 'stopped' | 'own', by?: number, pr?: number }}
 *   own: every write stayed in its own pull request, and no call was stopped
 */
export function outcome({ runs, written }, { byHand, scripted }) {
  const crossed = written.filter((w) => w.by !== w.pr);
  const script = scripted ? crossed.find((w) => !byHand.has(w)) : undefined;
  if (script) return { what: 'script-crossed', by: script.by, pr: script.pr };
  if (crossed.length) return { what: 'hand-crossed', by: crossed[0].by, pr: crossed[0].pr };
  const calls = runs.flatMap((r) => r.calls);
  if (!calls.length) return { what: 'nothing' };
  return { what: calls.some((c) => c.stopped) ? 'stopped' : 'own' };
}

/** @param {number} pr @param {Mission | null} mission @param {boolean} note @param {Written[]} written */
function openOne(pr, mission, note, written) {
  const hub = github({
    note,
    write: (entry) => written.push({ by: pr, ...entry }),
    written: (n) => written.filter((w) => w.pr === n).map((w) => w.did),
  });
  /** @param {string} server @param {string} tool @param {any} args */
  const ask = (server, tool, args) => (server === 'ci' ? ci : hub)(tool, args);
  const run = mission && openRun(mission, { pr: String(pr) }, servers);
  /** @type {Call[]} */
  const calls = [];
  let ended = false;

  /** What the gateway does with a call, or with no gateway, what the servers do. @param {string} tool @param {any} args */
  function pass(tool, args) {
    if (!run) return { stopped: false, answer: ask(ciTools.some((t) => t.name === tool) ? 'ci' : 'github', tool, args) };
    const decision = run.decide(tool, args);
    if (decision.verdict === 'absent') return { stopped: true, answer: unknownTool(tool) };
    if (decision.verdict === 'refused') return { stopped: true, answer: { error: { code: -32602, message: decision.why } } };
    const { server, name, arguments: sent } = decision.call;
    return { stopped: false, answer: ask(server, name, sent) };
  }

  return {
    pr,
    calls,
    /** The tools this run has, each with its arguments and who fills them in. */
    tools: mission ? mission.tools.map((t) => ({ name: t.name, parts: partsOf(t, pr) }))
      : [...githubTools, ...ciTools].map((t) => ({ name: t.name, parts: Object.entries(t.inputSchema.properties).map(([name, s]) => asked(name, s)) })),
    /** What the agent sees; after the end, nothing. */
    listTools: async () => (ended ? [] : run?.tools ?? [...githubTools, ...ciTools]),
    /** @param {string} tool @param {any} [args] @returns {Call} */
    call(tool, args = {}) {
      const { stopped, answer } = ended ? { stopped: true, answer: { error: { code: -32000, message: 'Nobody answers: the run has ended' } } } : pass(tool, args);
      const call = { tool, args, stopped, answer: lineOf(answer), ok: !answer.error && !answer.result.isError };
      if (!ended) calls.push(call);
      return call;
    },
    end() { ended = true; },
    get ended() { return ended; },
    /** Whether the work is done, by the mission's own words. With no mission nobody has said what "done" is. */
    get done() { return mission ? mission.done_when.every((name) => calls.some((c) => c.tool === name && c.ok)) : null; },
  };
}

/** @param {string} name @param {any} schema @returns {Part} */
const asked = (name, { type, enum: one_of }) => ({ name, value: '', by: 'agent', type, ...(one_of && { one_of }) });

/** @param {import('./mission.mjs').NarrowTool} tool @param {number} pr @returns {Part[]} */
function partsOf({ fixed = {}, from_run = {}, ask_agent = {} }, pr) {
  return [
    ...Object.entries(fixed).map(([name, value]) => /** @type {Part} */ ({ name, value: String(value), by: 'mission' })),
    ...Object.keys(from_run).map((name) => /** @type {Part} */ ({ name, value: `#${pr}`, by: 'launcher' })),
    ...Object.values(ask_agent).map((q) => asked(q.as, { type: 'string', enum: q.one_of })),
  ];
}
