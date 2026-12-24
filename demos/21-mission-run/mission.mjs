// @ts-check
// The whole decision, with no input or output: a mission and the values of one run go in, and out
// comes the list of tools that exist in this run and the exact call each of them becomes.
//
// Every argument of an upstream call has one of four sources:
//   fixed      written in the mission, the same in every run
//   from_run   given by whoever starts the run, the same for the whole run
//   ask_agent  chosen by the agent, under the name the mission gives it
//   report     put together by the gateway: what this run's tools returned, and apart from it the agent's own words
// Anything else the agent sends is refused, and a mission with a hole in it does not start.
//
// A tool with `once` writes at most one time in a run, also when an answer was lost: before each write the
// gateway looks whether the mark of this run is already there.

/**
 * @typedef {{ as: string, one_of?: string[] }} Question
 * @typedef {{ name: string, description: string, from: string, fixed?: Record<string, any>,
 *   from_run?: Record<string, string>, ask_agent?: Record<string, Question>, report?: Record<string, Report>, once?: Once }} NarrowTool
 * @typedef {{ results_of: string[], note?: { as: string } }} Report
 *   results_of: the mission's tools whose last answer goes in; note: the agent may add words under this name
 * @typedef {{ mark_in: string, look_with: { from: string, fixed?: Record<string, any>, from_run?: Record<string, string> } }} Once
 *   mark_in: the argument that carries the mark; look_with: the call whose answer shows what is already there
 * @typedef {{ mission: string, prompt: string, inputs: Record<string, string>, deadline_s: number,
 *   done_when: string[], tools: NarrowTool[] }} Mission
 * @typedef {import('./mcp.mjs').Tool} Tool
 * @typedef {{ server: string, name: string, arguments: Record<string, any> }} UpstreamCall
 * @typedef {{ verdict: 'send', call: UpstreamCall, once?: { look: UpstreamCall, mark: string } } | { verdict: 'absent' } | { verdict: 'refused', why: string }} Decision
 */

const FIELDS = {
  mission: ['mission', 'prompt', 'inputs', 'deadline_s', 'done_when', 'tools'],
  tool: ['name', 'description', 'from', 'fixed', 'from_run', 'ask_agent', 'report', 'once'],
  question: ['as', 'one_of'],
  report: ['results_of', 'note'],
  note: ['as'],
  once: ['mark_in', 'look_with'],
  look: ['from', 'fixed', 'from_run'],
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
 * @param {string} [id] the name of this run. A retry of the same work gets the same one
 */
export function openRun(mission, given, upstream, id) {
  onlyKnown('mission', mission, FIELDS.mission);
  deadlineOf(mission);
  const inputs = checkInputs(mission, given);
  taskOf(mission, inputs);
  /** @type {Map<string, { shown: Tool, lower: (args: any) => Decision }>} */
  const tools = new Map();
  /** What each tool returned last in this run. @type {Results} */
  const results = new Map();
  for (const tool of mission.tools) {
    if (tools.has(tool.name)) throw new Error(`${tool.name}: named twice`);
    tools.set(tool.name, narrow(tool, inputs, upstream, id, results));
  }
  for (const tool of mission.tools) for (const name of Object.values(tool.report ?? {}).flatMap((r) => r.results_of)) {
    const source = mission.tools.find((t) => t !== tool && t.name === name);
    if (!source) throw new Error(`${tool.name}: there is no other tool "${name}" to report on`);
    reportable(tool, source);
  }
  for (const name of mission.done_when) if (!tools.has(name)) throw new Error(`done_when: no tool "${name}"`);
  return {
    inputs,
    /** What the agent sees. */
    tools: [...tools.values()].map((t) => t.shown),
    /** What a call of the agent becomes. @param {string} name @param {any} args @returns {Decision} */
    decide: (name, args) => tools.get(name)?.lower(args ?? {}) ?? { verdict: 'absent' },
    /** The answer to a call that was sent. A later report states it. @param {string} name @param {import('./mcp.mjs').Answer} answer */
    heard(name, { result, error }) {
      const text = error ? error.message : (result.content ?? []).map((/** @type {any} */ c) => c.text ?? '').join(' ');
      results.set(name, { text, ok: !error && !result.isError, calls: (results.get(name)?.calls ?? 0) + 1 });
    },
  };
}

/** @typedef {Map<string, { text: string, ok: boolean, calls: number }>} Results */

/** The two headings of a report. The page finds the agent's part by the second. */
export const STATED = 'Stated by the gateway, from this run:', WORDS = 'The agent\'s own words, not checked:';

/**
 * The text of a report. What a tool returned stays on one line, as code: it can hold neither a heading nor an order to GitHub.
 * The agent's words come last, in a block of code with a fence longer than any in them. Nothing in them can close it, so
 * where the comment is drawn as Markdown they stay inside. A quote would not do: `</blockquote>` or a footnote leaves it.
 * @param {Report} report @param {string} words @param {Results} results
 */
function written({ results_of }, words, results) {
  const facts = results_of.map((name) => {
    const last = results.get(name);
    if (!last) return `- ${name}: no result, no finished run of it in this gateway`;
    const text = last.text.replace(/[\s\x85]+/g, ' ').replaceAll('`', "'").trim();
    return `- ${name}${last.calls > 1 ? `, the last of ${last.calls} calls` : ''}${last.ok ? '' : ', failed'}: \`${text.length > 500 ? `${text.slice(0, 100)} … ${text.slice(-400)}` : text || 'nothing'}\``;
  });
  const fence = '`'.repeat(Math.max(3, ...(words.match(/`+/g) ?? []).map((run) => run.length + 1)));
  const own = words.trim() && `\n\n${WORDS}\n${fence}\n${words.trim()}\n${fence}`;
  return `${STATED}\n${facts.join('\n')}${own}`;
}

/**
 * A result is worth stating only if the agent did not make it, and only in the place it is about.
 * @param {NarrowTool} tool the one that reports @param {NarrowTool} source the one it reports on
 */
function reportable(tool, source) {
  const open = [tool, source].find((t) => Object.keys(t.ask_agent ?? {}).length);
  if (open) throw new Error(`${tool.name}: the agent may not choose "${Object.keys(open.ask_agent ?? {})[0]}" of ${open.name}`);
  if (source.report) throw new Error(`${tool.name}: ${source.name} is a report itself`);
  const place = Object.values(tool.from_run ?? {}), about = Object.values(source.from_run ?? {});
  const lost = place.find((input) => !about.includes(input)) ?? (place.length ? undefined : about[0]);
  if (lost !== undefined) throw new Error(`${tool.name}: it and ${source.name} must both use "${lost}"`);
  for (const [arg, value] of Object.entries(tool.fixed ?? {})) {
    if (Object.hasOwn(source.fixed ?? {}, arg) && source.fixed?.[arg] !== value) throw new Error(`${tool.name}: it and ${source.name} have different values for "${arg}"`);
  }
}

/**
 * How to find out whether this run has already written, checked before the start.
 * @param {NarrowTool} tool @param {any} target the server's tool that writes
 * @param {Record<string, any>} settled the arguments of the write that the mission and the run give
 * @param {Record<string, string>} inputs @param {Record<string, Tool[]>} upstream @param {string | undefined} id
 */
function looking({ name, from, once, from_run = {}, ask_agent = {} }, target, settled, inputs, upstream, id) {
  if (!once || typeof once !== 'object') throw new Error(`${name}: "once" must say where the mark goes and how to look`);
  const { mark_in, look_with } = once;
  onlyKnown(`${name}.once`, once, FIELDS.once);
  if (!look_with) throw new Error(`${name}.once: "look_with" is needed`);
  onlyKnown(`${name}.once.look_with`, look_with, FIELDS.look);
  if (id === undefined || !/^[\w-]{1,100}$/.test(id)) throw new Error(`${name}.once: the run needs an id of letters, digits, _ and -`);
  if (!/^[\w-]+$/.test(name)) throw new Error(`${name}.once: only letters, digits, _ and - in the tool's name`);
  const { properties = {}, required = [] } = target.inputSchema;
  if (!required.includes(mark_in) || properties[mark_in].type !== 'string' || properties[mark_in].enum) throw new Error(`${name}.once: "${mark_in}" cannot carry a mark`);
  // If the agent chose the place, the gateway could look in one place and write in another.
  const open = Object.keys(ask_agent).find((arg) => arg !== mark_in);
  if (open !== undefined) throw new Error(`${name}.once: the agent may not choose "${open}"`);
  const look = narrow({ name: `${name}.once.look_with`, description: '', ...look_with }, inputs, upstream).lower({});
  if (look.verdict !== 'send') throw new Error(`${name}.once: cannot look`);
  // The look has to go where the write goes: the same server, every value of the run, and no argument that says otherwise.
  if (look.call.server !== from.split('/')[0]) throw new Error(`${name}.once: it writes to ${from.split('/')[0]} and looks in ${look.call.server}`);
  for (const input of Object.values(from_run)) {
    if (!Object.values(look_with.from_run ?? {}).includes(input)) throw new Error(`${name}.once: the look does not use "${input}"`);
  }
  for (const [arg, value] of Object.entries(look.call.arguments)) {
    if (Object.hasOwn(settled, arg) && settled[arg] !== value) throw new Error(`${name}.once: the write and the look have different values for "${arg}"`);
  }
  // Plain text that a reader sees too: something hidden may be cleaned off on its way back.
  return { look: look.call, mark: `[${name}, run ${id}]` };
}

/** @param {NarrowTool} tool @param {Record<string, string>} inputs @param {Record<string, Tool[]>} upstream @param {string} [id] @param {Results} [results] */
function narrow(tool, inputs, upstream, id, results = new Map()) {
  onlyKnown(tool.name, tool, FIELDS.tool);
  const [server, name] = tool.from.split('/');
  const target = upstream[server]?.find((t) => t.name === name);
  if (!target) throw new Error(`${tool.name}: ${tool.from} does not exist`);
  const { properties = {}, required = [] } = target.inputSchema;
  const { fixed = {}, from_run = {}, ask_agent = {}, report = {} } = tool;

  // No argument has two sources, and no required one is without any. An optional argument without a
  // source is never sent.
  const sources = [fixed, from_run, ask_agent, report].flatMap((s) => Object.keys(s));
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
  const reports = Object.entries(report);
  for (const [arg, r] of reports) {
    onlyKnown(`${tool.name}.${arg}`, r, FIELDS.report);
    if (properties[arg].type !== 'string' || properties[arg].enum) throw new Error(`${tool.name}: "${arg}" cannot carry a report`);
    if (!Array.isArray(r.results_of) || !r.results_of.length) throw new Error(`${tool.name}.${arg}: "results_of" must be a list of tools`);
    if (r.note !== undefined) onlyKnown(`${tool.name}.${arg}.note`, r.note, FIELDS.note);
    if (r.note !== undefined && !/^\w+$/.test(r.note.as ?? '')) throw new Error(`${tool.name}.${arg}: "as" must name the note for the agent`);
  }
  const notes = reports.flatMap(([, { note }]) => (note ? [note.as] : []));
  const names = [...questions.map(([, q]) => q.as), ...notes];
  if (new Set(names).size !== names.length) throw new Error(`${tool.name}: asks the agent twice under one name`);
  for (const [arg, q] of questions) {
    onlyKnown(`${tool.name}.${arg}`, q, FIELDS.question);
    if (typeof q.as !== 'string' || !/^\w+$/.test(q.as)) throw new Error(`${tool.name}.${arg}: "as" must name it for the agent`);
    if (q.one_of !== undefined && !(Array.isArray(q.one_of) && q.one_of.length)) throw new Error(`${tool.name}.${arg}: "one_of" must be a list`);
    for (const choice of q.one_of ?? []) pin(arg, choice);
  }

  const once = tool.once === undefined ? undefined : looking(tool, target, pinned, inputs, upstream, id);

  return {
    shown: {
      name: tool.name,
      description: tool.description,
      inputSchema: {
        type: 'object',
        properties: Object.fromEntries([
          ...questions.map(([arg, q]) => [q.as, q.one_of ? { type: 'string', enum: q.one_of } : { type: properties[arg].type }]),
          ...notes.map((as) => [as, { type: 'string' }]),
        ]),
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
      for (const [arg, r] of reports) {
        const words = r.note && Object.hasOwn(args, r.note.as) ? args[r.note.as] ?? '' : '';
        if (typeof words !== 'string') return { verdict: 'refused', why: `"${r.note?.as}": text is needed` };
        call.arguments[arg] = written(r, words, results);
      }
      if (!once) return { verdict: 'send', call };
      call.arguments[/** @type {Once} */ (tool.once).mark_in] += `\n\n${once.mark}`;
      return { verdict: 'send', call, once };
    },
  };
}

/** The servers a mission needs, by name. How to start them is for whoever runs it to say. @param {Mission} mission */
export const serversOf = ({ tools }) => [...new Set(tools.map((t) => t.from.split('/')[0]))];

/** For each of a mission's tools, the name of the server's tool behind it. @param {Mission} mission @returns {Record<string, string>} */
export const originsOf = ({ tools }) => Object.fromEntries(tools.map((t) => [t.name, t.from.split('/')[1]]));
