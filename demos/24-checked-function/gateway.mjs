// @ts-check
// What stands between the agent and the raw tools during a run. The agent sees the published functions and nothing else.

import { check } from './check.mjs';
import { read } from './language.mjs';
import { refused, taints, withSources } from './labels.mjs';
import { run } from './run.mjs';

/**
 * @typedef {(args: any) => unknown} Tool
 * @typedef {{ tool: string, args: any, line: number, done: boolean, raw?: { tool: string, args: any } }} Step
 *   a call of a raw tool that a function tried; raw: what a named source stands for
 * @typedef {{ result: unknown, steps: Step[], refused?: string, byRule?: boolean }} Answer
 *   refused: why there is no result; byRule: it was the rule about outside text
 */

/** Refused by the rule about outside text. */
class Tainted extends Error {}

/**
 * One run of an agent.
 * @param {{ labels: import('./labels.mjs').Labels, sources?: import('./labels.mjs').Sources, tools: Record<string, Tool>, functions: string[], unchecked?: boolean }} options
 *   functions: the texts to publish; unchecked: publish them as they are, to see what the check is for
 */
export function openRun({ labels: rawLabels, sources: declared = {}, tools, functions, unchecked = false }) {
  const sources = structuredClone(declared);
  const labels = withSources(rawLabels, sources);
  /** @type {Map<string, { fn: import('./language.mjs').Fn, label?: import('./labels.mjs').Label }>} */
  const published = new Map();
  for (const source of functions) {
    if (unchecked) {
      const fn = read(source, Object.keys(labels), Object.keys(sources));
      published.set(fn.name, { fn });
      continue;
    }
    const verdict = check(source, rawLabels, sources);
    if (!verdict.ok) throw new Error('A function that did not pass the check cannot be published');
    if (published.has(verdict.fn.name)) throw new Error(`Two functions have the name ${verdict.fn.name}`);
    published.set(verdict.fn.name, verdict);
  }
  let tainted = false;

  return {
    /** What the agent is told. */
    list: () => [...published.values()].map(({ fn }) => `${fn.name}(${fn.params.join(', ')})`),
    isTainted: () => tainted,
    /** @param {string} name @param {Record<string, unknown>} [args] @returns {Answer} */
    call(name, args = {}) {
      const it = published.get(name);
      if (!it) return { result: null, steps: [], refused: 'Unknown tool' };
      // The function carries the labels of its calls, so it is refused at the door and not in the middle.
      if (it.label && refused(it.label, tainted)) return { result: null, steps: [], refused: `${name} acts outside, and this run has read outside text. Nothing was called`, byRule: true };
      /** @type {Step[]} */
      const steps = [];
      try {
        const result = run(it.fn, args, (tool, given, line) => {
          const named = Object.hasOwn(sources, tool) ? sources[tool] : undefined;
          const raw = named && { tool: named.from, args: structuredClone(named.fixed) };
          /** @type {Step} */
          const step = { tool, args: given, line, done: false, ...(raw && { raw }) };
          steps.push(step);
          // The same rule again at every call. For a checked function it never says no.
          if (refused(labels[tool], tainted)) throw new Tainted(`line ${line}: ${tool} acts outside, and this run has read outside text`);
          tainted ||= taints(labels[tool]);
          const answer = raw ? tools[raw.tool](structuredClone(raw.args)) : tools[tool](given);
          step.done = true;
          // A copy, so that a function cannot write into what a tool keeps, and a later run read it back as trusted.
          return structuredClone(answer);
        });
        return { result, steps };
      } catch (e) {
        if (!(e instanceof Error)) throw e;
        return { result: null, steps, refused: e.message, byRule: e instanceof Tainted };
      }
    },
  };
}
