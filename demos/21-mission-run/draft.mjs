// @ts-check
// A mission while a person is still putting it together, with no input or output. The builder page changes a
// draft; `missionOf` turns it into the same mission file that the gateway reads.

import { openRun } from './mission.mjs';
import { ciTools, githubTools } from './toys.mjs';

/**
 * @typedef {import('./mission.mjs').Mission} Mission
 * @typedef {{ by: 'agent', as: string, one_of?: string[] } | { by: 'mission', value: string } | { by: 'launcher' } | { by: 'nobody' }} Source
 *   who gives one argument of a server's tool. nobody: it is never sent
 * @typedef {{ name: string, description: string, from: string, sources: Record<string, Source> }} DraftTool
 * @typedef {{ mission: string, prompt: string, tools: DraftTool[] }} Draft
 */

export const servers = { github: githubTools, ci: ciTools };
/** What this lab's launcher knows about a run: the number of its pull request, and nothing else. */
const inputs = { pr: '[1-9][0-9]{0,5}' };
/** Where the draft is kept between the two pages. */
export const KEPT = 'demo-21-draft';

/** @returns {Draft} */
export const emptyDraft = () => ({ mission: 'my-mission', prompt: 'Check pull request #{{pr}}. Read it, run the tests, then leave one comment with what you found.', tools: [] });

/** A server's tool, with its schema. @param {string} from "server/tool" */
export function originOf(from) {
  const [server, name] = from.split('/');
  const tool = servers[/** @type {keyof typeof servers} */ (server)]?.find((t) => t.name === name);
  if (!tool) throw new Error(`${from} does not exist`);
  return tool;
}
/** @param {string} from @returns {[string, { type: string, enum?: string[] }, boolean][]} name, schema, required */
export const argumentsOf = (from) => {
  const { properties, required } = originOf(from).inputSchema;
  return Object.entries(properties).map(([name, schema]) => [name, schema, required.includes(name)]);
};

/** A tool as the server offers it: every argument is the agent's, under its own name. @param {Draft} draft @param {string} from @returns {DraftTool} */
export function unchanged(draft, from) {
  const origin = originOf(from);
  let name = origin.name;
  for (let n = 2; draft.tools.some((t) => t.name === name); n++) name = `${origin.name}_${n}`;
  return { name, description: origin.description, from, sources: Object.fromEntries(argumentsOf(from).map(([arg]) => [arg, { by: 'agent', as: arg }])) };
}
/** @param {DraftTool} tool */
export const isUnchanged = ({ name, from, sources }) => name === originOf(from).name
  && Object.entries(sources).every(([arg, s]) => s.by === 'agent' && s.as === arg);

/** @param {Draft} draft @returns {Mission} */
export function missionOf({ mission, prompt, tools }) {
  const comments = tools.filter((t) => t.from === 'github/add_issue_comment');
  return {
    mission, prompt, inputs, deadline_s: 300,
    done_when: (comments.length ? comments.slice(0, 1) : tools.slice(-1)).map((t) => t.name),
    servers: { github: ['node', 'github-toy.mjs'], ci: ['node', 'ci-toy.mjs'] },
    tools: tools.map(({ name, description, from, sources }) => {
      const schemas = Object.fromEntries(argumentsOf(from).map(([arg, schema]) => [arg, schema]));
      /** @type {Record<string, any>} */
      const fixed = {};
      /** @type {Record<string, string>} */
      const from_run = {};
      /** @type {Record<string, import('./mission.mjs').Question>} */
      const ask_agent = {};
      for (const [arg, s] of Object.entries(sources)) {
        const { type, enum: one_of } = schemas[arg];
        if (s.by === 'mission') fixed[arg] = type === 'number' && /^\d+$/.test(s.value) ? Number(s.value) : s.value;
        if (s.by === 'launcher') from_run[arg] = 'pr';
        if (s.by === 'agent') {
          const choices = s.one_of ?? one_of;
          ask_agent[arg] = { as: s.as, ...(choices && { one_of: choices }) };
        }
      }
      return {
        name, description, from,
        ...(Object.keys(fixed).length && { fixed }), ...(Object.keys(from_run).length && { from_run }), ...(Object.keys(ask_agent).length && { ask_agent }),
      };
    }),
  };
}

/** @param {Mission} mission @returns {Draft} */
export const draftOf = ({ mission, prompt, tools }) => ({
  mission, prompt,
  tools: tools.map(({ name, description, from, fixed = {}, from_run = {}, ask_agent = {} }) => ({
    name, description, from,
    sources: Object.fromEntries(argumentsOf(from).map(([arg]) => [arg, /** @type {Source} */ (
      arg in fixed ? { by: 'mission', value: String(fixed[arg]) } : arg in from_run ? { by: 'launcher' }
        : arg in ask_agent ? { by: 'agent', ...ask_agent[arg] } : { by: 'nobody' })])),
  })),
});

/**
 * Why this draft cannot start yet, or null. Past the first questions it is the gateway's own check that answers.
 * @param {Draft} draft @returns {{ what: 'no-name' } | { what: 'no-tools' } | { what: 'no-value', tool: string, arg: string } | { what: 'refused', why: string } | null}
 */
export function problemOf(draft) {
  if (!draft.mission.trim()) return { what: 'no-name' };
  if (!draft.tools.length) return { what: 'no-tools' };
  for (const { name, sources } of draft.tools) {
    if (!/^\w+$/.test(name)) return { what: 'refused', why: `"${name}" cannot be a tool's name: letters, digits and _ only` };
    for (const [arg, s] of Object.entries(sources)) if (s.by === 'mission' && !s.value.trim()) return { what: 'no-value', tool: name, arg };
  }
  try {
    openRun(missionOf(draft), { pr: '7' }, servers);
    return null;
  } catch (e) {
    return { what: 'refused', why: /** @type {Error} */ (e).message };
  }
}

/** The draft kept by the builder, or null when there is none that can be read. @param {string | null} text @returns {Draft | null} */
export function readDraft(text) {
  try {
    const draft = JSON.parse(text ?? 'null');
    if (!draft) return null;
    problemOf(draft); // throws when it is not a draft
    missionOf(draft);
    return draft;
  } catch {
    return null;
  }
}
