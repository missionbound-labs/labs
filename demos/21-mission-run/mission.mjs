// @ts-check
// The whole decision, with no input or output: a mission and the values of one run go in, and out
// comes the list of tools that exist in this run and the exact call each of them becomes.
//
// Every argument of an upstream call has one of three sources:
//   fixed      written in the mission, the same in every run
//   from_run   given by whoever starts the run, the same for the whole run
//   ask_agent  chosen by the agent, under the name the mission gives it
// Anything else the agent sends is refused, and a mission with a hole in it does not start.

/**
 * @typedef {{ as: string, one_of?: string[] }} Question
 * @typedef {{ name: string, description: string, from: string, fixed?: Record<string, any>,
 *   from_run?: Record<string, string>, ask_agent?: Record<string, Question> }} NarrowTool
 * @typedef {{ mission: string, prompt: string, inputs: Record<string, string>, deadline_s: number,
 *   done_when: string[], servers: Record<string, string[]>, tools: NarrowTool[] }} Mission
 * @typedef {import('./mcp.mjs').Tool} Tool
 * @typedef {{ server: string, name: string, arguments: Record<string, any> }} UpstreamCall
 * @typedef {{ verdict: 'send', call: UpstreamCall } | { verdict: 'absent' } | { verdict: 'refused', why: string }} Decision
 */

const FIELDS = {
  mission: ['mission', 'prompt', 'inputs', 'deadline_s', 'done_when', 'servers', 'tools'],
  tool: ['name', 'description', 'from', 'fixed', 'from_run', 'ask_agent'],
  question: ['as', 'one_of'],
};

/** A field nobody reads is a rule nobody applies, so it stops the start. @param {string} where @param {object} value @param {string[]} known */
function onlyKnown(where, value, known) {
  for (const key of Object.keys(value)) if (!known.includes(key)) throw new Error(`${where}: unknown field "${key}"`);
}

/**
 * The values of one run, checked. @param {Mission} mission @param {Record<string, string>} given
 * @returns {Record<string, string>}
 */
export function checkInputs(mission, given) {
  for (const name of Object.keys(given)) if (!Object.hasOwn(mission.inputs, name)) throw new Error(`this mission has no input "${name}"`);
  for (const [name, pattern] of Object.entries(mission.inputs)) {
    if (!Object.hasOwn(given, name)) throw new Error(`the run needs a value for "${name}"`);
    if (!new RegExp(`^(?:${pattern})$`).test(given[name])) throw new Error(`"${given[name]}" is not a valid "${name}"`);
  }
  return { ...given };
}

/**
 * Open one run of a mission. Throws when the mission and the servers do not fit together.
 * @param {Mission} mission @param {Record<string, string>} given the run's values
 * @param {Record<string, Tool[]>} upstream what each server really offers
 */
export function openRun(mission, given, upstream) {
  onlyKnown('mission', mission, FIELDS.mission);
  const inputs = checkInputs(mission, given);
  /** @type {Map<string, { shown: Tool, lower: (args: any) => Decision }>} */
  const tools = new Map();
  for (const tool of mission.tools) {
    if (tools.has(tool.name)) throw new Error(`${tool.name}: named twice`);
    tools.set(tool.name, narrow(tool, inputs, upstream));
  }
  for (const name of mission.done_when) if (!tools.has(name)) throw new Error(`done_when: no tool "${name}"`);
  return {
    inputs,
    /** What the agent sees. */
    tools: [...tools.values()].map((t) => t.shown),
    /** What a call of the agent becomes. @param {string} name @param {any} args @returns {Decision} */
    decide: (name, args) => tools.get(name)?.lower(args ?? {}) ?? { verdict: 'absent' },
  };
}

/** @param {NarrowTool} tool @param {Record<string, string>} inputs @param {Record<string, Tool[]>} upstream */
function narrow(tool, inputs, upstream) {
  onlyKnown(tool.name, tool, FIELDS.tool);
  const [server, name] = tool.from.split('/');
  const target = upstream[server]?.find((t) => t.name === name);
  if (!target) throw new Error(`${tool.name}: ${tool.from} does not exist`);
  const { properties = {}, required = [] } = target.inputSchema;
  const { fixed = {}, from_run = {}, ask_agent = {} } = tool;

  // Each upstream argument has exactly one source, and none is left for the agent to discover.
  const sources = [fixed, from_run, ask_agent].flatMap((s) => Object.keys(s));
  for (const arg of sources) {
    if (!Object.hasOwn(properties, arg)) throw new Error(`${tool.name}: ${tool.from} has no argument "${arg}"`);
    if (sources.indexOf(arg) !== sources.lastIndexOf(arg)) throw new Error(`${tool.name}: "${arg}" has two sources`);
  }
  for (const arg of required) if (!sources.includes(arg)) throw new Error(`${tool.name}: nobody gives "${arg}"`);

  /** @param {string} arg @param {string} value */
  const typed = (arg, value) => (properties[arg].type === 'number' ? Number(value) : value);
  /** @type {Record<string, any>} */
  const pinned = { ...fixed };
  for (const [arg, input] of Object.entries(from_run)) {
    if (!Object.hasOwn(inputs, input)) throw new Error(`${tool.name}: the mission has no input "${input}"`);
    pinned[arg] = typed(arg, inputs[input]);
  }

  const questions = Object.entries(ask_agent);
  const names = questions.map(([, q]) => q.as);
  if (new Set(names).size !== names.length) throw new Error(`${tool.name}: asks the agent twice under one name`);
  for (const [arg, q] of questions) onlyKnown(`${tool.name}.${arg}`, q, FIELDS.question);

  return {
    shown: {
      name: tool.name,
      description: tool.description,
      inputSchema: {
        type: 'object',
        properties: Object.fromEntries(questions.map(([, q]) => [q.as, { type: 'string', ...(q.one_of && { enum: q.one_of }) }])),
        required: names,
        additionalProperties: false,
      },
    },
    /** @param {any} args @returns {Decision} */
    lower(args) {
      const extra = Object.keys(args).find((key) => !names.includes(key));
      if (extra !== undefined) return { verdict: 'refused', why: `${tool.name} has no argument "${extra}"` };
      const call = { server, name, arguments: { ...pinned } };
      for (const [arg, q] of questions) {
        const value = Object.hasOwn(args, q.as) ? args[q.as] : undefined;
        if (typeof value !== 'string' || value === '') return { verdict: 'refused', why: `${tool.name} needs a text "${q.as}"` };
        if (q.one_of && !q.one_of.includes(value)) return { verdict: 'refused', why: `"${q.as}" must be one of: ${q.one_of.join(', ')}` };
        call.arguments[arg] = typed(arg, value);
      }
      return { verdict: 'send', call };
    },
  };
}
