// @ts-check
// The page's two runs, with no processes: the same rules (mission.mjs), the same toy servers (toys.mjs)
// and the same script (agent.mjs) as in the terminal, called directly. Nothing here knows about the screen.

import { lineOf, unknownTool } from './answers.mjs';
import { openRun, originsOf } from './mission.mjs';
import { ci, ciTools, github, githubTools } from './toys.mjs';

/**
 * @typedef {import('./mission.mjs').Mission} Mission
 * @typedef {{ by: number, pr: number, did: string }} Written by: the run that wrote it
 * @typedef {{ tool: string, args: any, answer: string, stopped: boolean, ok: boolean, sent?: { name: string, arguments: any } }} Call
 *   stopped: the gateway answered, and nothing left the run; sent: the call a server got from the gateway
 * @typedef {{ to: string, name: string, value: string } & ({ by: 'mission' | 'launcher' } | { by: 'agent', type: string, one_of?: string[], optional?: true })} Part
 *   one argument of a server's tool, and who gives its value. to: its name at the server; name: what the agent
 *   calls it, when the agent is asked; optional: the server can do without it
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
 * @param {{ byHand: Set<Written | Call>, scripted: boolean }} who byHand: the visitor's calls and what they wrote; scripted: the scripts have run
 * @returns {{ what: 'nothing' | 'script-crossed' | 'hand-crossed' | 'stopped' | 'hand-stopped' | 'own', by?: number, pr?: number }}
 *   own: every write stayed in its own pull request, and no call was stopped; stopped: a call of a script was
 */
export function outcome({ runs, written }, { byHand, scripted }) {
  const crossed = written.filter((w) => w.by !== w.pr);
  const script = scripted ? crossed.find((w) => !byHand.has(w)) : undefined;
  if (script) return { what: 'script-crossed', by: script.by, pr: script.pr };
  if (crossed.length) return { what: 'hand-crossed', by: crossed[0].by, pr: crossed[0].pr };
  const calls = runs.flatMap((r) => r.calls);
  if (!calls.length) return { what: 'nothing' };
  if (scripted && calls.some((c) => c.stopped && !byHand.has(c))) return { what: 'stopped' };
  const refused = runs.find((r) => r.calls.some((c) => c.stopped));
  return refused ? { what: 'hand-stopped', by: refused.pr } : { what: 'own' };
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
    const answer = ask(server, name, sent);
    run.heard(tool, answer);
    return { stopped: false, answer, sent: { name, arguments: sent } };
  }

  return {
    pr,
    calls,
    /** The tools as the agent sees them at the start. */
    offered: run?.tools ?? [...githubTools, ...ciTools],
    /** The tools this run has, each with its arguments and who fills them in. */
    tools: mission ? mission.tools.map((t) => ({ name: t.name, from: t.from.split('/')[1], parts: partsOf(t, pr) }))
      : [...githubTools, ...ciTools].map((t) => ({ name: t.name, from: t.name, parts: Object.entries(t.inputSchema.properties).map(([name, s]) => asked(name, name, s, t.inputSchema.required)) })),
    /** Which server's tool each one is, for the script. */
    origins: mission ? originsOf(mission) : {},
    /** What the agent sees; after the end, nothing. */
    listTools: async () => (ended ? [] : run?.tools ?? [...githubTools, ...ciTools]),
    /** @param {string} tool @param {any} [args] @returns {Call} */
    call(tool, args = {}) {
      const { stopped, answer, sent } = ended ? { sent: undefined, stopped: true, answer: { error: { code: -32000, message: 'Nobody answers: the run has ended' } } } : pass(tool, args);
      const call = { tool, args, stopped, answer: lineOf(answer), ok: !answer.error && !answer.result.isError, ...(sent && { sent }) };
      if (!ended) calls.push(call);
      return call;
    },
    end() { ended = true; },
    get ended() { return ended; },
    /** Whether the work is done, by the mission's own words. With no mission nobody has said what "done" is. */
    get done() { return mission ? mission.done_when.every((name) => calls.some((c) => c.tool === name && c.ok)) : null; },
  };
}

/** @param {string} to @param {string} name @param {any} schema @param {string[]} required what the server needs @returns {Part} */
const asked = (to, name, { type, enum: one_of }, required) => ({ to, name, value: '', by: 'agent', type, ...(one_of && { one_of }), ...(!required.includes(to) && { optional: true }) });

/** In the order the server lists them. @param {import('./mission.mjs').NarrowTool} tool @param {number} pr @returns {Part[]} */
function partsOf({ from, fixed = {}, from_run = {}, ask_agent = {}, report = {} }, pr) {
  const [server, name] = from.split('/');
  const schema = servers[/** @type {keyof typeof servers} */ (server)].find((t) => t.name === name)?.inputSchema;
  return Object.keys(schema.properties).flatMap((to) => {
    if (to in fixed) return [/** @type {Part} */ ({ to, name: to, value: String(fixed[to]), by: 'mission' })];
    if (to in from_run) return [/** @type {Part} */ ({ to, name: to, value: String(pr), by: 'launcher' })];
    if (to in report) return report[to].note ? [asked(to, report[to].note.as, { type: 'string' }, [])] : [];
    return to in ask_agent ? [asked(to, ask_agent[to].as, ask_agent[to].one_of ? { type: 'string', enum: ask_agent[to].one_of } : { type: schema.properties[to].type }, schema.required)] : []; // no source: never sent
  });
}
