// @ts-check
// Goes through every path of a function before it runs, and applies the rule of labels.mjs to each. It runs nothing and asks nobody.

import { NotInLanguage, read } from './language.mjs';
import { refused, taints, withSources } from './labels.mjs';

/**
 * A step on the way to a line: a turn, or the call that brought outside text. For a loop, `turn` is the time round it.
 * @typedef {{ line: number, what: 'yes' | 'no' | 'loop' | 'none' | 'read', turn?: number, tool?: string }} Step
 * @typedef {{ tool: string, line: number, route: Step[], always: boolean }} Finding
 *   tool, line: the call that would be refused; route: one way there, with the one step that read outside text
 *   always: whichever way the function gets to that call, outside text has been read
 * What is known at one place in the function. `null` means that no path gets here.
 * @typedef {{ route: Step[], shared: Step[], read: Step | null, sure: boolean } | null} State
 *   route: one way here, through a read if there is one; shared: the steps that every way here has
 *   read: set when outside text could have been read by now; sure: it was, whichever way we came
 * @typedef {{ ok: true, fn: import('./language.mjs').Fn, label: import('./labels.mjs').Label, tools: string[] }} Accepted
 * @typedef {{ ok: false, findings: Finding[], error?: undefined } | { ok: false, findings: [], error: { message: string, line: number } }} Refused
 */

/** The steps with which both begin. @param {Step[]} a @param {Step[]} b */
function common(a, b) {
  let same = 0;
  while (same < a.length && a[same] === b[same]) same++;
  return a.slice(0, same);
}

/** @param {State} a @param {State} b @returns {State} */
function join(a, b) {
  if (!a || !b) return a ?? b;
  const sure = a.sure && b.sure;
  const shared = common(a.shared, b.shared);
  // If the two agree on the read, or on there being none, the turns in which they differ do not matter.
  if (a.read === b.read) return { route: common(a.route, b.route), shared, read: a.read, sure };
  // Otherwise one of the two ways explains what follows.
  const { route, read } = a.read ? a : b;
  return { route, shared, read, sure };
}

/**
 * Knows the tools and the sources only by what is declared about them, and calls none.
 * @param {string} source @param {import('./labels.mjs').Labels} rawLabels @param {import('./labels.mjs').Sources} [sources] @returns {Accepted | Refused}
 */
export function check(source, rawLabels, sources = {}) {
  const labels = withSources(rawLabels, sources);
  /** @type {import('./language.mjs').Fn} */
  let fn;
  try {
    fn = read(source, Object.keys(labels), Object.keys(sources));
  } catch (e) {
    if (!(e instanceof NotInLanguage)) throw e;
    return { ok: false, findings: [], error: { message: e.message, line: e.line } };
  }
  /** One for each call in the text. @type {Map<object, Finding>} */
  const findings = new Map();
  /** Calls that some way also gets to without outside text. @type {Set<object>} */
  const clean = new Set();
  /** @type {Set<string>} */
  const tools = new Set();

  /** @param {State} state @param {Step} turn @returns {State} */
  const go = (state, turn) => state && { ...state, route: [...state.route, turn], shared: [...state.shared, turn] };

  /** @param {import('./language.mjs').Expr[]} list @param {State} state @returns {State} */
  function each(list, state) {
    for (const e of list) state = expr(e, state);
    return state;
  }

  /** @param {import('./language.mjs').Expr | null} e @param {State} state @returns {State} */
  function expr(e, state) {
    if (!e || !state) return state;
    switch (e.kind) {
      case 'value': case 'name': return state;
      case 'template': return each(e.parts, state);
      case 'list': return each(e.items, state);
      case 'object': return each(e.fields.map(([, value]) => value), state);
      case 'field': case 'unary': return expr(e.of, state);
      case 'index': return expr(e.at, expr(e.of, state));
      case 'method': return each(e.args, expr(e.of, state));
      case 'binary': return expr(e.right, expr(e.left, state));
      case 'either': {
        const left = expr(e.left, state);
        const goesOn = e.op === '&&' ? 'yes' : 'no', stops = e.op === '&&' ? 'no' : 'yes';
        return join(expr(e.right, go(left, { line: e.line, what: goesOn })), go(left, { line: e.line, what: stops }));
      }
      case 'choice': return branch(e.test, e.line, state, (s) => expr(e.yes, s), (s) => expr(e.no, s));
      case 'tool': {
        const now = expr(e.args, state);
        if (!now) return now;
        const label = labels[e.tool];
        tools.add(e.tool);
        if (!now.sure) clean.add(e);
        if (now.read && refused(label, true) && !findings.has(e)) findings.set(e, { tool: e.tool, line: e.line, route: now.route, always: true });
        if (!taints(label) || now.sure) return now;
        // From here on it is sure, because of this call. An earlier one, on some ways only, explains nothing any more.
        /** @type {Step} */
        const read = { line: e.line, what: 'read', tool: e.tool };
        const route = [...now.shared, read];
        return { route, shared: route, read, sure: true };
      }
    }
  }

  /** @param {import('./language.mjs').Expr} test @param {number} line @param {State} state @param {(s: State) => State} yes @param {(s: State) => State} no */
  function branch(test, line, state, yes, no) {
    const tested = expr(test, state);
    return join(yes(go(tested, { line, what: 'yes' })), no(go(tested, { line, what: 'no' })));
  }

  /** @param {import('./language.mjs').Stmt[]} body @param {State} state @returns {State} */
  function all(body, state) {
    for (const stmt of body) state = one(stmt, state);
    return state;
  }

  /** @param {import('./language.mjs').Stmt} stmt @param {State} state @returns {State} */
  function one(stmt, state) {
    if (!state) return state;
    switch (stmt.kind) {
      case 'set': return expr(stmt.to, state);
      case 'do': return expr(stmt.value, state);
      case 'return': expr(stmt.value, state); return null;
      case 'if': return branch(stmt.test, stmt.line, state, (s) => all(stmt.yes, s), (s) => all(stmt.no, s));
      case 'for': {
        const before = expr(stmt.list, state);
        /** @param {State} s @param {number} turn */
        const round = (s, turn) => all(stmt.body, go(s, { line: stmt.line, what: 'loop', turn }));
        const once = round(before, 1);
        // The state only ever goes from "not read" to "read", so a second time round shows all that a hundredth would.
        const more = once?.read && !before?.read ? round(once, 2) : once;
        return join(join(once, more), go(before, { line: stmt.line, what: 'none' }));
      }
    }
  }

  all(fn.body, { route: [], shared: [], read: null, sure: false });
  if (findings.size) return { ok: false, findings: [...findings].map(([call, finding]) => ({ ...finding, always: !clean.has(call) })) };
  // The function has every label that one of its calls has.
  const used = [...tools].map((tool) => labels[tool]);
  return { ok: true, fn, tools: [...tools], label: { reads_outside: used.some((l) => l.reads_outside), acts_outside: used.some((l) => l.acts_outside) } };
}

/** A finding in words, one step a line. @param {Finding} finding */
export function explain({ tool, line, route, always }) {
  return [
    always ? 'By then outside text has been read, whichever way it came. One of the ways:' : 'There is a path on which this happens:',
    ...route.map((step) => `line ${step.line}: ${{
      yes: 'the condition is true', no: 'the condition is false', loop: `time ${step.turn} round the loop`, none: 'the list is empty',
      read: `${step.tool} brings outside text`,
    }[step.what]}`),
    `line ${line}: ${tool} acts outside after that`,
  ];
}
