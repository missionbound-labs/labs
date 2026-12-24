// @ts-check
// A small part of JavaScript, read into a tree. What is not in it is refused, so the checker never has to guess:
// the name of every tool stands in the text, every loop goes over a list, and there is no way to other code.
// The gateway runs this same tree (run.mjs). The text is never given to JavaScript.

/**
 * @typedef {{ line: number }} At
 * @typedef {At & (
 *   { kind: 'value', value: string | number | boolean | null } |
 *   { kind: 'name', name: string } |
 *   { kind: 'template', parts: Expr[] } |
 *   { kind: 'list', items: Expr[] } |
 *   { kind: 'object', fields: [string, Expr][] } |
 *   { kind: 'field', of: Expr, name: string } |
 *   { kind: 'index', of: Expr, at: Expr } |
 *   { kind: 'method', of: Expr, name: string, args: Expr[] } |
 *   { kind: 'tool', tool: string, args: Expr | null } |
 *   { kind: 'unary', op: string, of: Expr } |
 *   { kind: 'binary', op: string, left: Expr, right: Expr } |
 *   { kind: 'either', op: '&&' | '||', left: Expr, right: Expr } |
 *   { kind: 'choice', test: Expr, yes: Expr, no: Expr }
 * )} Expr
 * @typedef {At & (
 *   { kind: 'set', name: string, to: Expr, declares: boolean } |
 *   { kind: 'if', test: Expr, yes: Stmt[], no: Stmt[] } |
 *   { kind: 'for', name: string, list: Expr, body: Stmt[] } |
 *   { kind: 'return', value: Expr | null } |
 *   { kind: 'do', value: Expr }
 * )} Stmt
 * @typedef {{ name: string, params: string[], body: Stmt[] }} Fn
 * @typedef {{ type: 'word' | 'string' | 'number' | 'template' | 'sign' | 'end', text: string, line: number, parts?: (string | Token[])[] }} Token
 */

export class NotInLanguage extends Error {
  /** @param {string} message @param {number} line */
  constructor(message, line) {
    super(message);
    this.line = line;
  }
}

/** The methods a value has. None of them changes anything but the list it is called on. */
export const METHODS = ['includes', 'startsWith', 'toLowerCase', 'trim', 'split', 'slice', 'join', 'push'];

const RESERVED = new Set(('const let var if else for of in return function true false null undefined while do break continue switch case ' +
  'try catch finally throw new delete typeof instanceof void this class extends super import export async await yield eval arguments').split(' '));
const SIGNS = ['===', '!==', '...', '&&', '||', '<=', '>=', '=>', '==', '!=', '++', '--', '+=', '-=', '?.', '??',
  ...'(){}[].,;:?=<>+-*/%!'];
/** Weakest first. */
const LEVELS = [['||'], ['&&'], ['===', '!=='], ['<', '>', '<=', '>='], ['+', '-'], ['*', '/', '%']];
const DEEPEST = 60, DEEPEST_TREE = 400, LONGEST = 10_000;

/** @param {string} source @param {number} [line] @returns {Token[]} */
function tokens(source, line = 1) {
  /** @type {Token[]} */
  const found = [];
  let i = 0;
  /** What a backslash means. @param {string} c */
  const escaped = (c) => {
    const known = /** @type {Record<string, string>} */ ({ n: '\n', t: '\t', '\\': '\\', "'": "'", '"': '"', '`': '`', $: '$' })[c];
    if (known === undefined) throw new NotInLanguage(`"\\${c}" is not an escape this language has`, line);
    return known;
  };
  while (i < source.length) {
    const c = source[i];
    if (c === '\n') { line++; i++; continue; }
    if (/\s/.test(c)) { i++; continue; }
    if (source.startsWith('//', i)) { while (i < source.length && source[i] !== '\n') i++; continue; }
    if (source.startsWith('/*', i)) {
      const end = source.indexOf('*/', i + 2);
      if (end < 0) throw new NotInLanguage('a comment does not end', line);
      line += source.slice(i, end).split('\n').length - 1;
      i = end + 2;
      continue;
    }
    const word = /^[A-Za-z_$][\w$]*/.exec(source.slice(i, i + 200));
    if (word) { found.push({ type: 'word', text: word[0], line }); i += word[0].length; continue; }
    const number = /^\d+(\.\d+)?/.exec(source.slice(i, i + 40));
    if (number) {
      if (/[\w$]/.test(source[i + number[0].length] ?? '') || /^0\d/.test(number[0])) throw new NotInLanguage('a number is written in a way this language does not have', line);
      found.push({ type: 'number', text: number[0], line });
      i += number[0].length;
      continue;
    }
    if (c === '"' || c === "'") {
      let text = '';
      for (i++; source[i] !== c; i++) {
        if (i >= source.length || source[i] === '\n') throw new NotInLanguage('a string does not end on its line', line);
        text += source[i] === '\\' ? escaped(source[++i] ?? '') : source[i];
      }
      i++;
      found.push({ type: 'string', text, line });
      continue;
    }
    if (c === '`') {
      const start = line;
      /** @type {(string | Token[])[]} */
      const parts = [''];
      for (i++; source[i] !== '`'; i++) {
        if (i >= source.length) throw new NotInLanguage('a template does not end', start);
        if (source.startsWith('${', i)) {
          const end = source.indexOf('}', i);
          const inside = source.slice(i + 2, end < 0 ? undefined : end);
          if (end < 0 || /[`'"{]/.test(inside)) throw new NotInLanguage('inside ${ } only a simple expression can stand, with no quotes or braces', line);
          parts.push(tokens(inside, line), '');
          line += inside.split('\n').length - 1;
          i = end;
          continue;
        }
        if (source[i] === '\n') line++;
        parts[parts.length - 1] += source[i] === '\\' ? escaped(source[++i] ?? '') : source[i];
      }
      i++;
      found.push({ type: 'template', text: '', line: start, parts });
      continue;
    }
    const sign = SIGNS.find((s) => source.startsWith(s, i));
    if (!sign) throw new NotInLanguage(`"${c}" is not a part of this language`, line);
    found.push({ type: 'sign', text: sign, line });
    i += sign.length;
  }
  found.push({ type: 'end', text: 'the end of the text', line });
  return found;
}

/**
 * Reads one function. Every name is known before it is used, and no name hides another.
 * @param {string} source @param {Iterable<string>} toolNames the raw tools, as "server.tool"
 * @param {Iterable<string>} [fixed] those of them that take no arguments, because the owner has fixed them all @returns {Fn}
 */
export function read(source, toolNames, fixed = []) {
  if (source.length > LONGEST) throw new NotInLanguage(`the function is longer than ${LONGEST} characters`, 1);
  const complete = new Set(fixed), tools = new Set(toolNames), servers = new Set([...tools].map((name) => name.split('.')[0]));
  let list = tokens(source), at = 0, depth = 0;
  /** The names of each block we are in, and whether they can change. @type {Map<string, boolean>[]} */
  const scopes = [new Map()];

  const next = () => list[at];
  /** @param {string} text */
  const is = (text) => (next().type === 'sign' || next().type === 'word') && next().text === text;
  /** @param {string} text */
  const take = (text) => is(text) && !!++at;
  /** @param {string} message @returns {never} */
  const no = (message, line = next().line) => { throw new NotInLanguage(message, line); };
  /** @param {string} text */
  const need = (text) => { if (!take(text)) no(`expected "${text}" and found "${next().text}"`); };
  /** @template T @param {() => T} inside @returns {T} */
  const deeper = (inside) => {
    if (++depth > DEEPEST) no('the function is nested too deeply');
    const done = inside();
    depth--;
    return done;
  };
  /** @param {string} name */
  const known = (name) => scopes.find((scope) => scope.has(name));

  /** @param {boolean} changes */
  function declare(changes) {
    const { type, text, line } = next();
    if (type !== 'word' || RESERVED.has(text)) no(`"${text}" cannot be a name`);
    if (servers.has(text)) no(`"${text}" is a server, so nothing else can have this name`);
    if (known(text)) no(`the name "${text}" is already taken`, line);
    at++;
    scopes[scopes.length - 1].set(text, changes);
    return text;
  }

  /** @returns {Expr} */
  function expression() {
    return deeper(() => {
      const { line } = next();
      const test = level(0);
      if (!take('?')) return test;
      const yes = expression();
      need(':');
      return { kind: 'choice', test, yes, no: expression(), line };
    });
  }

  /** @param {number} n @returns {Expr} */
  function level(n) {
    if (n === LEVELS.length) return unary();
    let left = level(n + 1);
    while (next().type === 'sign' && LEVELS[n].includes(next().text)) {
      const { text: op, line } = list[at++];
      const right = level(n + 1);
      left = op === '&&' || op === '||' ? { kind: 'either', op, left, right, line } : { kind: 'binary', op, left, right, line };
    }
    return left;
  }

  /** @returns {Expr} */
  function unary() {
    const { text: op, line } = next();
    if (take('!') || take('-')) return { kind: 'unary', op, of: deeper(unary), line };
    let of = primary();
    for (;;) {
      const { line } = next();
      if (take('.')) {
        const { type, text } = next();
        if (type !== 'word') no('expected a name after the dot');
        at++;
        if (!is('(')) of = { kind: 'field', of, name: text, line };
        else if (METHODS.includes(text)) of = { kind: 'method', of, name: text, args: items('(', ')'), line };
        else no(`there is no method "${text}" in this language`, line);
      } else if (is('[')) {
        const inside = items('[', ']');
        if (inside.length !== 1) no('expected one index', line);
        of = { kind: 'index', of, at: inside[0], line };
      } else if (is('(')) no('only a tool of a server can be called, by its name', line);
      else return of;
    }
  }

  /** @param {string} open @param {string} close @returns {Expr[]} */
  function items(open, close) {
    /** @type {Expr[]} */
    const found = [];
    for (need(open); !take(close);) {
      found.push(expression());
      if (!is(close)) need(',');
    }
    return found;
  }

  /** @returns {Expr} */
  function primary() {
    const token = next(), { type, text, line } = token;
    if (type === 'string') { at++; return { kind: 'value', value: text, line }; }
    if (type === 'number') { at++; return { kind: 'value', value: Number(text), line }; }
    if (type === 'template') {
      at++;
      const parts = (token.parts ?? []).map((part) => {
        if (typeof part === 'string') return /** @type {Expr} */ ({ kind: 'value', value: part, line });
        const outer = /** @type {const} */ ([list, at]);
        [list, at] = [part, 0];
        const inside = expression();
        if (next().type !== 'end') no('inside ${ } only one expression can stand');
        [list, at] = outer;
        return inside;
      });
      return { kind: 'template', parts, line };
    }
    if (is('(')) {
      const inside = items('(', ')');
      if (inside.length !== 1) no('expected one expression in the parentheses', line);
      return inside[0];
    }
    if (is('[')) return { kind: 'list', items: items('[', ']'), line };
    if (take('{')) {
      /** @type {[string, Expr][]} */
      const fields = [];
      while (!take('}')) {
        const field = next();
        if (field.type !== 'word' && field.type !== 'string') no('expected the name of a field');
        at++;
        if (fields.some(([name]) => name === field.text)) no(`the field "${field.text}" is there twice`, field.line);
        if (take(':')) fields.push([field.text, expression()]);
        else if (field.type === 'word') fields.push([field.text, value(field)]);
        else need(':');
        if (!is('}')) need(',');
      }
      return { kind: 'object', fields, line };
    }
    if (type !== 'word') no(`did not expect "${text}"`);
    at++;
    if (text === 'true' || text === 'false') return { kind: 'value', value: text === 'true', line };
    if (text === 'null') return { kind: 'value', value: null, line };
    if (!servers.has(text)) return value(token);
    // A server is not a value. All one can do with it is call a tool whose name stands right here.
    if (!take('.') || next().type !== 'word') no(`after "${text}" the name of its tool has to stand in the text`, line);
    const tool = `${text}.${list[at++].text}`;
    if (!tools.has(tool)) no(`there is no labelled tool "${tool}"`, line);
    if (!is('(')) no(`"${tool}" can only be called`, line);
    const args = items('(', ')');
    if (args.length && complete.has(tool)) no(`"${tool}" takes no arguments: its owner has fixed them`, line);
    if (args.length > 1) no(`"${tool}" takes one object with its arguments`, line);
    return { kind: 'tool', tool, args: args[0] ?? null, line };
  }

  /** @param {Token} token @returns {Expr} */
  function value({ text, line }) {
    if (RESERVED.has(text)) no(`"${text}" is not a part of this language here`, line);
    if (!known(text)) no(`"${text}" is not known here: not a parameter, a name of this function or a server`, line);
    return { kind: 'name', name: text, line };
  }

  /** @returns {Stmt[]} */
  function block() {
    if (is('const') || is('let')) no('a new name needs a block, { … }, around it');
    if (!is('{')) return within(() => [statement()]);
    need('{');
    return within(() => {
      /** @type {Stmt[]} */
      const body = [];
      while (!take('}')) {
        if (next().type === 'end') no('a "{" is not closed');
        body.push(statement());
      }
      return body;
    });
  }

  /** @param {() => Stmt[]} inside @param {() => void} [first] */
  function within(inside, first) {
    scopes.push(new Map());
    first?.();
    const body = deeper(inside);
    scopes.pop();
    return body;
  }

  function ends() {
    if (!take(';') && !is('}') && next().type !== 'end' && next().line === list[at - 1].line) no(`expected ";" and found "${next().text}"`);
  }

  /** @returns {Stmt} */
  function statement() {
    const { type, text, line } = next();
    if (take('const') || take('let')) {
      // The name is not known in its own first value.
      const place = at++;
      need('=');
      const to = expression(), after = at;
      at = place;
      const name = declare(text === 'let');
      at = after;
      ends();
      return { kind: 'set', name, to, declares: true, line };
    }
    if (take('if')) {
      need('(');
      const test = expression();
      need(')');
      const yes = block();
      return { kind: 'if', test, yes, no: take('else') ? block() : [], line };
    }
    if (take('for')) {
      need('(');
      if (!take('const')) no('a loop here is always "for (const … of …)", over a list', line);
      const place = at++;
      if (!take('of')) no('a loop here is always "for (const … of …)", over a list', line);
      const over = expression(), after = at;
      /** @type {string} */
      let name = '';
      const body = within(() => block(), () => { at = place; name = declare(false); at = after; need(')'); });
      return { kind: 'for', name, list: over, body, line };
    }
    if (take('return')) {
      const empty = is(';') || is('}') || next().line !== line;
      const value = empty ? null : expression();
      ends();
      return { kind: 'return', value, line };
    }
    if (type === 'word' && RESERVED.has(text) && !['true', 'false', 'null'].includes(text)) no(`"${text}" is not a part of this language`);
    if (type === 'word' && list[at + 1].text === '=' && list[at + 1].type === 'sign') {
      const scope = known(text);
      if (!scope) no(`"${text}" is not known here`);
      if (!scope?.get(text)) no(`"${text}" cannot be changed`);
      at += 2;
      const to = expression();
      ends();
      return { kind: 'set', name: text, to, declares: false, line };
    }
    const done = expression();
    ends();
    return { kind: 'do', value: done, line };
  }

  need('function');
  const { type, text: name } = next();
  if (type !== 'word' || RESERVED.has(name)) no('the function needs a name');
  at++;
  /** @type {string[]} */
  const params = [];
  for (need('('); !take(')');) {
    params.push(declare(false));
    if (!is(')')) need(',');
  }
  if (!is('{')) no('expected "{"');
  const body = block();
  if (next().type !== 'end') no('after the function nothing else can stand');
  if (tooDeep(body)) no('the function is nested too deeply', 1);
  return { name, params, body };
}

/** A long chain makes a deep tree without any nesting in the text, so the finished tree is measured too. @param {object} tree */
function tooDeep(tree) {
  /** @type {[object, number][]} */
  const left = [[tree, 0]];
  for (let next = left.pop(); next; next = left.pop()) {
    const [part, deep] = next;
    if (deep > DEEPEST_TREE) return true;
    for (const inner of Object.values(part)) if (typeof inner === 'object' && inner) left.push([inner, deep + 1]);
  }
  return false;
}
