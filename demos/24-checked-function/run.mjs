// @ts-check
// Runs the tree that the checker went through, step by step. A tool is reached only through `call`.

const MOST_STEPS = 20_000, LONGEST_TEXT = 100_000, DEEPEST_VALUE = 100;

/** The function cannot go on: a mistake in it, or a limit. */
export class Stopped extends Error {}

/** @param {any} value */
const isText = (value) => typeof value === 'string';

/**
 * @param {import('./language.mjs').Fn} fn @param {Record<string, unknown>} args
 * @param {(tool: string, args: any, line: number) => unknown} call
 */
export function run(fn, args, call) {
  /** The checker made sure that no two names meet, so one table is enough. @type {Map<string, any>} */
  const names = new Map(fn.params.map((name) => [name, Object.hasOwn(args, name) ? args[name] : undefined]));
  let steps = 0;
  /** Set once the function has returned. @type {{ value: any } | undefined} */
  let returned;

  /** @param {number} line @param {string} why @returns {never} */
  const stop = (line, why) => { throw new Stopped(`line ${line}: ${why}`); };

  /**
   * A copy, for a value that leaves the function or goes into a list. It costs a step for every item, so a value that is huge
   * or contains itself cannot come about. @param {any} value @param {number} line @param {number} [deep] @returns {any}
   */
  function copy(value, line, deep = 0) {
    if (++steps > MOST_STEPS || deep > DEEPEST_VALUE) stop(line, 'the value is too large');
    if (typeof value !== 'object' || !value) return value;
    if (Array.isArray(value)) return value.map((item) => copy(item, line, deep + 1));
    const made = Object.create(null);
    for (const name of Object.keys(value)) made[name] = copy(value[name], line, deep + 1);
    return made;
  }

  /** @param {any} value @param {number} line */
  function text(value, line) {
    const said = isText(value) ? value : typeof value === 'object' && value ? JSON.stringify(copy(value, line)) : String(value);
    return said.length > LONGEST_TEXT ? stop(line, 'the text is too long') : said;
  }

  /** @param {import('./language.mjs').Expr} e @returns {any} */
  function expr(e) {
    if (++steps > MOST_STEPS) stop(e.line, 'too many steps');
    switch (e.kind) {
      case 'value': return e.value;
      case 'name': return names.get(e.name);
      case 'template': return text(e.parts.map((part) => text(expr(part), e.line)).join(''), e.line);
      case 'list': return e.items.map(expr);
      case 'object': {
        const made = Object.create(null);
        for (const [name, value] of e.fields) made[name] = expr(value);
        return made;
      }
      case 'field': return part(expr(e.of), e.name, e.line);
      case 'index': { const of = expr(e.of); const at = expr(e.at); return isText(at) || typeof at === 'number' ? part(of, at, e.line) : stop(e.line, 'an index is a number or a text'); }
      case 'method': { const of = expr(e.of); return method(of, e.name, e.args.map(expr), e.line); }
      case 'unary': { const of = expr(e.of); return e.op === '!' ? !of : typeof of === 'number' ? -of : stop(e.line, '"-" needs a number'); }
      case 'either': { const left = expr(e.left); return (e.op === '&&' ? left : !left) ? expr(e.right) : left; }
      case 'choice': return expr(expr(e.test) ? e.yes : e.no);
      case 'binary': return binary(e.op, expr(e.left), expr(e.right), e.line);
      case 'tool': { const given = e.args ? copy(expr(e.args), e.line) : {}; return call(e.tool, given, e.line); }
    }
  }

  /** Only what the value itself holds, nothing JavaScript adds to it. @param {any} of @param {any} name @param {number} line */
  function part(of, name, line) {
    if (of === null || of === undefined) stop(line, `there is no "${name}" in an empty value`);
    if ((isText(of) || Array.isArray(of)) && name === 'length') return of.length;
    if (isText(of) || typeof of === 'object') return Object.hasOwn(Object(of), name) ? of[name] : undefined;
    return undefined;
  }

  /** @param {any} of @param {string} name @param {any[]} args @param {number} line */
  function method(of, name, args, line) {
    const known = isText(of) ? ['includes', 'startsWith', 'toLowerCase', 'trim', 'split', 'slice'] : Array.isArray(of) ? ['includes', 'slice', 'join', 'push'] : [];
    if (!known.includes(name)) stop(line, `this value has no "${name}"`);
    if (name === 'slice' && args.some((arg) => typeof arg !== 'number')) stop(line, '"slice" needs numbers');
    if (name === 'join') return text(of.map((/** @type {any} */ item) => text(item, line)).join(args.length ? text(args[0], line) : ','), line);
    if (name === 'push') return of.push(...args.map((arg) => copy(arg, line)));
    // A list of many letters costs as much as a list of anything else.
    if (name === 'split') return copy(of.split(...args.map((arg) => text(arg, line))), line);
    return isText(of) ? /** @type {any} */ (of)[name](...args.map((arg) => (name === 'slice' ? arg : text(arg, line)))) : of[name](...args);
  }

  /** @param {string} op @param {any} left @param {any} right @param {number} line */
  function binary(op, left, right, line) {
    switch (op) {
      case '===': return left === right;
      case '!==': return left !== right;
    }
    if (op === '+' && (isText(left) || isText(right))) return text(text(left, line) + text(right, line), line);
    for (const value of [left, right]) if (typeof value !== 'number' && !isText(value)) stop(line, `"${op}" needs numbers or texts`);
    switch (op) {
      case '<': return left < right;
      case '>': return left > right;
      case '<=': return left <= right;
      case '>=': return left >= right;
      case '+': return left + right;
      case '-': return left - right;
      case '*': return left * right;
      case '/': return left / right;
      default: return left % right;
    }
  }

  /** @param {import('./language.mjs').Stmt[]} body */
  function all(body) {
    for (const stmt of body) {
      if (returned) return;
      one(stmt);
    }
  }

  /** @param {import('./language.mjs').Stmt} stmt */
  function one(stmt) {
    switch (stmt.kind) {
      case 'set': names.set(stmt.name, expr(stmt.to)); return;
      case 'do': expr(stmt.value); return;
      case 'return': { const value = stmt.value ? copy(expr(stmt.value), stmt.line) : null; returned = { value }; return; }
      case 'if': all(expr(stmt.test) ? stmt.yes : stmt.no); return;
      case 'for': {
        const list = expr(stmt.list);
        if (!Array.isArray(list)) stop(stmt.line, 'the loop needs a list');
        for (const item of [...list]) {
          if (++steps > MOST_STEPS) stop(stmt.line, 'too many steps');
          if (returned) return;
          names.set(stmt.name, item);
          all(stmt.body);
        }
      }
    }
  }

  all(fn.body);
  return returned?.value ?? null;
}
