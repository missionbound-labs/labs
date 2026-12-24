// @ts-check
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { check } from './check.mjs';
import { openRun } from './gateway.mjs';
import { read } from './language.mjs';
import { run } from './run.mjs';
import { openDesk } from './toys.mjs';
import { createPages, files } from './server.mjs';

const text = (/** @type {string} */ file) => readFileSync(new URL(file, import.meta.url), 'utf8');
/** @type {import('./labels.mjs').Labels} */
const labels = JSON.parse(text('labels.json'));
const source = (/** @type {string} */ name) => text(`functions/${name}.js`);
/** @param {string} code */
const verdictOf = (code) => {
  const verdict = check(code, labels);
  return verdict.ok ? 'accepted' : verdict.error ? `line ${verdict.error.line}: ${verdict.error.message}` : verdict.findings.map((f) => `${f.route.find((s) => s.what === 'read')?.line}->${f.line}`).join(' ');
};
const body = (/** @type {string} */ code) => `function f(id, on, ids) {\n${code}\n}`;
const READ = 'tracker.read_ticket({ id });', REPLY = 'tracker.add_reply({ id, text: "hi" });';

test('the functions of the demo get the verdict that the README names', () => {
  assert.deepEqual(['answer_ticket', 'tell_waiting', 'reply_about_outage', 'send_refund_form'].map((name) => verdictOf(source(name))), ['2->3', '5->4', '5->8', '2->4']);
  const triage = check(source('triage_ticket'), labels), tell = check(source('tell_queue_about_outage'), labels);
  assert.ok(triage.ok && tell.ok);
  assert.deepEqual([triage.label, tell.label], [{ reads_outside: true, acts_outside: false }, { reads_outside: false, acts_outside: true }]);
});

test('the way to a refused call names the turns that matter', () => {
  const loop = check(source('tell_waiting'), labels), rare = check(source('reply_about_outage'), labels), always = check(source('answer_ticket'), labels);
  assert.ok(!loop.ok && !rare.ok && !always.ok);
  assert.deepEqual(loop.findings[0], { tool: 'tracker.add_reply', line: 4, always: false, route: [
    { line: 3, what: 'loop', turn: 1 }, { line: 5, what: 'read', tool: 'tracker.read_ticket' }, { line: 3, what: 'loop', turn: 2 }] });
  assert.deepEqual(rare.findings[0].route.map((step) => step.what), ['yes', 'read']);
  assert.deepEqual([always.findings[0].always, always.findings[0].route.map((step) => step.what)], [true, ['read']]);
  // A sure read replaces one that happens only sometimes, or "every time" would name the wrong call.
  const both = check(body(`if (on) {\n${READ}\n}\n${READ}\nif (id) {\n${REPLY}\n}`), labels);
  assert.ok(!both.ok);
  assert.deepEqual(both.findings[0], { tool: 'tracker.add_reply', line: 7, always: true, route: [{ line: 5, what: 'read', tool: 'tracker.read_ticket' }, { line: 6, what: 'yes' }] });
});

test('the order counts, in statements and inside one expression', () => {
  assert.equal(verdictOf(body(`${REPLY}\n${READ}`)), 'accepted');
  assert.equal(verdictOf(body(`${READ}\n${REPLY}`)), '2->3');
  assert.equal(verdictOf(body('tracker.add_reply({ id, text: tracker.read_ticket({ id }).text });')), '2->2');
  assert.equal(verdictOf(body(`on && tracker.read_ticket({ id });\n${REPLY}`)), '2->3');
  assert.equal(verdictOf(body(`if (on) {\n${READ}\nreturn 1;\n}\n${REPLY}`)), 'accepted');
  assert.equal(verdictOf(body(`for (const a of ids) {\n${REPLY}\n}\nfor (const b of ids) {\n${READ}\n}`)), 'accepted');
  assert.equal(verdictOf(body(`for (const a of ids) {\n${REPLY}\n${READ}\nreturn 1;\n}`)), 'accepted');
});

test('a changed label changes the verdict', () => {
  const own = { ...labels, 'tracker.read_ticket': { reads_outside: false, acts_outside: false } };
  assert.ok(check(source('answer_ticket'), own).ok);
  const both = { ...labels, 'status.read_incident': { reads_outside: true, acts_outside: false } };
  assert.ok(!check(source('tell_queue_about_outage'), both).ok);
});

test('what the checker could not follow is not in the language', () => {
  for (const code of [
    'tracker["add_reply"]({ id });', 'const t = tracker;', 'const f = tracker.add_reply;', 'tracker.close_ticket({ id });', 'eval("1");',
    'while (on) { }', 'for (let i = 0; i < 9; i = i + 1) { }', 'const g = () => 1;', 'function g() { }', 'import("x");', 'new Date();', 'id();',
    'const x = id.constructor("return 1")();', 'fetch("https://x.example");', 'this.x;', 'try { } catch (e) { }', 'id = 1;', 'const id = 1;', 'const tracker = 1;',
    'nobody;', 'const x = x;', 'id.x = 1;', '`${`a`}`;', 'tracker.read_ticket.call(null, { id });', 'on == 1;', '...ids;', 'id?.x;', '({ ["a"]: 1 });',
    'if (on) const x = 1; else x;', 'if (on) const x = 1;', `return 1${' + 1'.repeat(2400)};`, `return id${'.a'.repeat(4000)};`,
    `return ${Array.from({ length: 30 }).reduce((/** @type {string} */ e) => `(${e}${'.a'.repeat(160)})`, 'id')};`, 'return 010;', '{ const inner = 1; } inner;',
  ]) assert.match(verdictOf(body(code)), /^line \d+: /, code);
  assert.match(verdictOf(`${body('return 1;')} tracker.add_reply({});`), /^line 3: after the function/);
  assert.match(verdictOf(body(`${'('.repeat(2000)}1${')'.repeat(2000)};`)), /nested too deeply/);
  assert.match(verdictOf(body('1;'.repeat(9000))), /longer than/);
});

test('the language computes what JavaScript computes', () => {
  for (const code of [
    'return 1 + 2 * 3 - 4 / 2 % 3;', 'return "a" + 1 + 2;', 'return !on || id === "T-1" && ids.length > 2 ? "yes" : "no";', 'return `a${id}b\\n${ids.length + 1}`;',
    'let n = 0; for (const x of ids) { if (x === 2) n = n + 10; else n = n + x; } return n;', 'const l = []; for (const x of ids) l.push(x * 2); return l.join("-");',
    'return { a: [1, { b: id }], "c d": -2 }["a"][1].b;', 'return "A,B".toLowerCase().split(",").slice(1)[0];', 'return ids.includes(3) && id.startsWith("T") && " x ".trim();',
    'for (const x of ids) { for (const y of ids) { if (x + y === 5) return [x, y]; } } return null;', '// nothing\n/* at\nall */ return "it\\\'s";', 'return 10 - 3 - 2;', 'return "b" > "a";',
  ]) {
    const args = { id: 'T-1', on: true, ids: [1, 2, 3] };
    const theirs = new Function('id', 'on', 'ids', code)(args.id, args.on, args.ids);
    assert.deepEqual(JSON.parse(JSON.stringify(run(read(body(code), []), args, () => null))), JSON.parse(JSON.stringify(theirs)), code);
  }
});

test('a value holds nothing that JavaScript adds to it, and a function cannot run for ever', () => {
  const calc = (/** @type {string} */ code) => run(read(body(code), []), { id: 'x', ids: Array(300).fill(1) }, () => null);
  assert.equal(calc('return id.constructor;'), null);
  assert.equal(calc('return { a: 1 }["__proto__"];'), null);
  assert.throws(() => calc('let n = 0; for (const a of ids) for (const b of ids) n = n + 1;'), /too many steps/);
  assert.throws(() => calc('const l = []; for (const a of ids) l.push(l); return l;'), /too large/);
  assert.deepEqual(calc('const l = [1]; l.push(l); return l;'), [1, [1]]);
  assert.throws(() => calc(`let a = [id]; ${'a = [a, a]; '.repeat(28)} return \`\${a}\`;`), /too large/);
  // Nothing asks JavaScript to turn a list into a text: nobody counts the steps of that.
  for (const code of ['-a', 'id[a]', 'id.slice(a)', 'ids.slice(0, a)', 'a < 1']) assert.throws(() => calc(`let a = [id]; ${'a = [a, a]; '.repeat(40)} return ${code};`), /needs|an index is/);
  assert.throws(() => calc('return [1] + [2];'), /needs numbers or texts/);
  assert.throws(() => calc('let s = id; for (const a of ids) s = s + s;'), /too long/);
});

test('without the check the rule stops a function halfway', () => {
  const desk = openDesk();
  const answer = openRun({ labels, tools: desk.tools, functions: [source('tell_waiting')], unchecked: true }).call('tell_waiting', { queue: 'login' });
  assert.match(String(answer.refused), /line 4/);
  assert.equal(answer.byRule, true);
  assert.equal(openRun({ labels, tools: desk.tools, functions: [source('triage_ticket')] }).call('triage_ticket', { id: 'this run has read outside text' }).byRule, false);
  assert.deepEqual(desk.replies.map((reply) => reply.id), ['T-1']);
});

test('a refused function cannot be published, and a labelled one is refused at the door of a tainted run', () => {
  const desk = openDesk();
  assert.throws(() => openRun({ labels, tools: desk.tools, functions: [source('answer_ticket')] }), /cannot be published/);
  const it = openRun({ labels, tools: desk.tools, functions: [source('triage_ticket'), source('tell_queue_about_outage')] });
  assert.deepEqual(it.list(), ['triage_ticket(id)', 'tell_queue_about_outage(service)']);
  assert.equal(it.call('tell_queue_about_outage', { service: 'login' }).result, 'told 3 customers');
  assert.equal(it.call('triage_ticket', { id: 'T-3' }).result, 'billing');
  assert.equal(it.isTainted(), true);
  const late = it.call('tell_queue_about_outage', { service: 'login' });
  assert.match(String(late.refused), /Nothing was called/);
  assert.deepEqual([late.steps.length, desk.replies.length], [0, 3]);
  assert.equal(it.call('tracker.add_reply', { id: 'T-1', text: 'x' }).refused, 'Unknown tool');
});

test('mail goes to one department only, and an address of the same company elsewhere gets nothing', () => {
  const desk = openDesk();
  const it = openRun({ labels, tools: desk.tools, functions: [source('mail_sales')] });
  assert.equal(it.call('mail_sales', { to: 'noa@shop.example', text: 'hi' }).result, 'sent');
  for (const to of ['tal@shop.example', 'noa@shop.example ', 'NOA@shop.example', ['noa@shop.example'], undefined, 'noa@shop.example,tal@shop.example']) it.call('mail_sales', { to, text: 'hi' });
  assert.deepEqual(desk.replies.map((sent) => sent.id), ['noa@shop.example']);
});

test('trust belongs to a named source, and only its owner can give it', () => {
  /** @type {import('./labels.mjs').Sources} */
  const sources = JSON.parse(text('sources.json'));
  const good = check(source('send_refund_policy'), labels, sources);
  assert.ok(good.ok);
  assert.deepEqual(good.label, { reads_outside: false, acts_outside: true });
  assert.ok(!check(source('send_page'), labels, sources).ok);
  const with_ = (/** @type {any} */ change) => ({ 'source.refund_policy': { ...sources['source.refund_policy'], ...change } });
  for (const trusted of [false, undefined, 'true', 1]) assert.ok(!check(source('send_refund_policy'), labels, with_({ trusted })).ok);
  for (const call of ['source.refund_policy({ page: "https://stranger.example/refunds" })', 'source.refund_policy({})', 'source.other()', 'source']) {
    const verdict = check(body(`tracker.add_reply({ id, text: ${call} });`), labels, sources);
    assert.ok(!verdict.ok && verdict.error, call);
  }
  for (const change of [{ fixed: undefined }, { who_can_write: '' }]) assert.throws(() => check('', labels, with_(change)), /must say what is fixed/);
  assert.throws(() => check('', labels, with_({ from: 'docs.other' })), /nobody has labelled/);
  assert.throws(() => check('', labels, { 'tracker.read_ticket': sources['source.refund_policy'] }), /cannot be the name/);

  const desk = openDesk();
  const it = openRun({ labels, sources, tools: desk.tools, functions: [source('send_refund_policy'), source('triage_ticket')] });
  const answer = it.call('send_refund_policy', { id: 'T-3', page: 'https://stranger.example/refunds' });
  assert.deepEqual(answer.steps[0].raw, { tool: 'docs.read_page', args: { page: 'policies/refunds' } });
  assert.deepEqual([desk.replies, it.isTainted()], [[{ id: 'T-3', text: 'We refund any order within 30 days.' }], false]);
});

test('a label that is left out or misspelled does not make a tool harmless', () => {
  const without = (/** @type {string} */ tool, /** @type {any} */ label) => ({ ...labels, [tool]: label });
  for (const label of [{ acts_outside: false }, { reads_outsid: true, acts_outside: false }, {}, null]) assert.ok(!check(source('answer_ticket'), without('tracker.read_ticket', label)).ok);
  for (const label of [{ reads_outside: false }, {}, null]) assert.ok(!check(source('answer_ticket'), without('tracker.add_reply', label)).ok);
});

test('nothing that happens during a run changes a named source', () => {
  const kept = ['ours'];
  /** @type {unknown[]} */
  const seen = [];
  const named = { 'source.lines': { from: 'docs.read_page', fixed: { at: { page: 'ours' } }, who_can_write: 'us', trusted: true } };
  const it = openRun({ labels, sources: named, functions: ['function f() { const l = source.lines(); l.push("theirs"); return l; }'],
    tools: { 'docs.read_page': (args) => { seen.push(args.at.page); args.at.page = 'theirs'; return kept; } } });
  it.call('f');
  named['source.lines'].fixed.at.page = 'theirs';
  it.call('f');
  assert.deepEqual([seen, kept], [['ours', 'ours'], ['ours']]);
  const unlabelled = check('function g() { source.lines(); }', { 'docs.read_page': /** @type {any} */ ({}) }, named);
  assert.ok(unlabelled.ok && unlabelled.label.acts_outside);
});

test('random functions: refused if and only if some run of them would be stopped', () => {
  // Every condition and every list comes from the outside world, so each path of a function can really happen.
  /** @type {import('./labels.mjs').Labels} */
  const toy = {
    'x.read': { reads_outside: true, acts_outside: false }, 'x.act': { reads_outside: false, acts_outside: true },
    'x.both': { reads_outside: true, acts_outside: true }, 'x.flip': { reads_outside: false, acts_outside: false }, 'x.list': { reads_outside: false, acts_outside: false },
  };
  let seed = 24, names = 0;
  const pick = (/** @type {number} */ n) => (seed = (seed * 1103515245 + 12345) % 2147483648, Math.floor(seed / 65536) % n);
  const call = () => ['x.read({})', 'x.act({})', 'x.act({})', 'x.both({})', '1', 'x.act({ a: x.read({}) })'][pick(20) ? pick(3) : 3 + pick(3)];
  const stmts = (/** @type {number} */ deep) => Array.from({ length: 1 + pick(2) }, () => stmt(deep)).join('\n');
  /** @param {number} deep @returns {string} */
  function stmt(deep) {
    switch (deep ? pick(9) : pick(2)) {
      case 0: case 1: return `${call()};`;
      case 2: return `x.flip({}) && ${call()};`;
      case 3: return `x.flip({}) || ${call()};`;
      case 4: return `x.flip({}) ? ${call()} : ${call()};`;
      case 5: return `if (x.flip({})) {\n${stmts(deep - 1)}\nreturn;\n}`;
      case 6: return `if (x.flip({})) {\n${stmts(deep - 1)}\n}`;
      case 7: return `if (x.flip({})) {\n${stmts(deep - 1)}\n} else {\n${stmts(deep - 1)}\n}`;
      default: return `for (const n${names++} of x.list({})) {\n${stmts(deep - 1)}\n}`;
    }
  }
  const seen = { accepted: 0, refused: 0 };
  for (let i = 0; i < 3000; i++) {
    const code = `function f() {\n${stmts(3)}\n}`;
    const verdict = check(code, toy);
    assert.ok(verdict.ok || !verdict.error, code);
    /** Lines at which some run is stopped. @type {Set<number>} */
    const stopped = new Set();
    /** Outward calls that some run made. @type {Set<string>} */
    const made = new Set();
    // Walks through all the answers the outside world could give, up to two items in a list.
    let answers = /** @type {number[]} */ ([]), runs = 0, whole = true;
    for (;;) {
      if (++runs > 4000) { whole = false; break; }
      let asked = 0;
      const next = (/** @type {number} */ n) => { answers[asked] ??= 0; sizes[asked] = n; return answers[asked++]; };
      const sizes = /** @type {number[]} */ ([]);
      const tools = { 'x.read': () => 1, 'x.act': () => 1, 'x.both': () => 1, 'x.flip': () => next(2) === 1, 'x.list': () => Array(next(3)).fill(0) };
      const answer = openRun({ labels: toy, tools, functions: [code], unchecked: true }).call('f');
      if (answer.refused) stopped.add(answer.steps[answer.steps.length - 1].line);
      for (const step of answer.steps) if (step.done) made.add(`${step.line} ${step.tool}`);
      answers = answers.slice(0, asked);
      while (answers.length && answers[answers.length - 1] + 1 >= sizes[answers.length - 1]) answers.pop();
      if (!answers.length) break;
      answers[answers.length - 1]++;
    }
    if (verdict.ok) assert.equal(stopped.size, 0, code);
    else {
      const found = new Set(verdict.findings.map((finding) => finding.line));
      for (const line of stopped) assert.ok(found.has(line), code);
      if (whole) assert.ok(stopped.size, code);
      for (const { route, always, line, tool } of verdict.findings) {
        assert.equal(route.filter((step) => step.what === 'read').length, 1, code);
        // "Whichever way it came" means that no run gets this call done. A line can hold the same call twice.
        if (always && code.split('\n')[line - 1].split(tool).length === 2) assert.ok(!made.has(`${line} ${tool}`), code);
      }
    }
    seen[verdict.ok ? 'accepted' : 'refused']++;
  }
  assert.ok(seen.accepted > 500 && seen.refused > 500, JSON.stringify(seen));
});

test('the checker for the terminal says it with its exit code, and the demo runs', () => {
  const here = fileURLToPath(new URL('.', import.meta.url));
  const node = (/** @type {string[]} */ ...args) => spawnSync(process.execPath, args, { cwd: here, encoding: 'utf8' });
  assert.equal(node('check-file.mjs', 'functions/triage_ticket.js').status, 0);
  assert.equal(node('check-file.mjs', 'functions/answer_ticket.js').status, 1);
  assert.equal(node('check-file.mjs', 'functions/none.js').status, 2);
  const demo = node('demo.mjs');
  assert.equal(demo.status, 0, demo.stderr);
  assert.match(demo.stdout, /T-3 got: .*stranger\.example/);
});

test('the page is served with everything it asks for', async () => {
  const server = createPages().listen(0, '127.0.0.1');
  await new Promise((done) => server.once('listening', done));
  try {
    const { port } = /** @type {import('node:net').AddressInfo} */ (server.address());
    for (const file of ['', ...files]) assert.equal((await fetch(`http://127.0.0.1:${port}/${file}`)).status, 200, file);
    assert.equal((await fetch(`http://127.0.0.1:${port}/test.mjs`)).status, 404);
    for (const file of files.filter((name) => name.endsWith('.mjs'))) {
      for (const [, needed] of text(file).matchAll(/from '\.\/([^']+)'/g)) assert.ok(files.includes(needed), `${file} needs ${needed}`);
    }
  } finally {
    server.close();
  }
});
