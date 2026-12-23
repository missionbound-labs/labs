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
 * A value for an argument, in the type the server wants. Throws when it cannot be one.
 * @param {any} schema the argument, as the server describes it @param {any} value
 */
function typed(schema, value) {
  const { type } = schema;
  const wantsNumber = type === 'number' || type === 'integer';
  const v = wantsNumber && typeof value === 'string' && /^-?\d+(\.\d+)?$/.test(value) ? Number(value) : value;
  const fits = type === 'integer' ? Number.isInteger(v) : ['string', 'number', 'boolean'].includes(type) && typeof v === type;
  if (!fits) throw new Error(`${JSON.stringify(value)} cannot be a value of type ${type}`);
  if (schema.enum && !schema.enum.includes(v)) throw new Error(`${JSON.stringify(value)} is not one of: ${schema.enum.join(', ')}`);
  return v;
}

/** The longest run: a day. A timer that is asked for more than 24.8 days fires at once. */
const LONGEST_S = 24 * 60 * 60;

/** How long a run may last, checked. The launcher needs it before anything starts. @param {Mission} mission */
export function deadlineOf({ deadline_s }) {
  if (typeof deadline_s !== 'number' || !(deadline_s > 0 && deadline_s <= LONGEST_S)) {
    throw new Error(`deadline_s: a number of seconds is needed, at most ${LONGEST_S}`);
  }
  return deadline_s;
}

/** The task of one run: the prompt with its values. @param {Mission} mission @param {Record<string, string>} inputs */
export const taskOf = (mission, inputs) => mission.prompt.replace(/\{\{(.*?)\}\}/g, (_, name) => {
  if (!Object.hasOwn(inputs, name)) throw new Error(`prompt: the mission has no input "${name}"`);
  return inputs[name];
});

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
  deadlineOf(mission);
  const inputs = checkInputs(mission, given);
  taskOf(mission, inputs);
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

  // No argument has two sources, and no required one is without any. An optional argument without a
  // source is never sent.
  const sources = [fixed, from_run, ask_agent].flatMap((s) => Object.keys(s));
  for (const arg of sources) {
    if (!Object.hasOwn(properties, arg)) throw new Error(`${tool.name}: ${tool.from} has no argument "${arg}"`);
    if (sources.indexOf(arg) !== sources.lastIndexOf(arg)) throw new Error(`${tool.name}: "${arg}" has two sources`);
  }
  for (const arg of required) if (!sources.includes(arg)) throw new Error(`${tool.name}: nobody gives "${arg}"`);

  /** The same check, before the start, with the place of the mistake. @param {string} arg @param {any} value */
  const pin = (arg, value) => {
    try { return typed(properties[arg], value); } catch (e) { throw new Error(`${tool.name}.${arg}: ${/** @type {Error} */ (e).message}`); }
  };
  /** @type {Record<string, any>} */
  const pinned = Object.fromEntries(Object.entries(fixed).map(([arg, value]) => [arg, pin(arg, value)]));
  for (const [arg, input] of Object.entries(from_run)) {
    if (!Object.hasOwn(inputs, input)) throw new Error(`${tool.name}: the mission has no input "${input}"`);
    pinned[arg] = pin(arg, inputs[input]);
  }

  const questions = Object.entries(ask_agent);
  const names = questions.map(([, q]) => q.as);
  if (new Set(names).size !== names.length) throw new Error(`${tool.name}: asks the agent twice under one name`);
  for (const [arg, q] of questions) {
    onlyKnown(`${tool.name}.${arg}`, q, FIELDS.question);
    if (typeof q.as !== 'string' || !/^\w+$/.test(q.as)) throw new Error(`${tool.name}.${arg}: "as" must name it for the agent`);
    if (q.one_of !== undefined && !(Array.isArray(q.one_of) && q.one_of.length)) throw new Error(`${tool.name}.${arg}: "one_of" must be a list`);
    for (const choice of q.one_of ?? []) pin(arg, choice);
  }

  return {
    shown: {
      name: tool.name,
      description: tool.description,
      inputSchema: {
        type: 'object',
        properties: Object.fromEntries(questions.map(([arg, q]) => [q.as, q.one_of ? { type: 'string', enum: q.one_of } : { type: properties[arg].type }])),
        required: questions.filter(([arg]) => required.includes(arg)).map(([, q]) => q.as),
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
        // What the server can do without, the agent may leave out. Then it is not sent.
        if (value === undefined && !required.includes(arg)) continue;
        if (value === undefined || value === null || value === '') return { verdict: 'refused', why: `${tool.name} needs a value for "${q.as}"` };
        if (q.one_of && !q.one_of.includes(value)) return { verdict: 'refused', why: `"${q.as}" must be one of: ${q.one_of.join(', ')}` };
        try {
          call.arguments[arg] = typed(properties[arg], value);
        } catch (e) {
          return { verdict: 'refused', why: `"${q.as}": ${/** @type {Error} */ (e).message}` };
        }
      }
      return { verdict: 'send', call };
    },
  };
}

/** For each of a mission's tools, the name of the server's tool behind it. @param {Mission} mission @returns {Record<string, string>} */
export const originsOf = ({ tools }) => Object.fromEntries(tools.map((t) => [t.name, t.from.split('/')[1]]));
