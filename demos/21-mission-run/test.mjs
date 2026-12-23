// @ts-check
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openRun } from './mission.mjs';
import { launch as start } from './launch.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const missionFile = join(here, 'mission.json');
/** @returns {import('./mission.mjs').Mission} */
const load = (file = missionFile) => JSON.parse(readFileSync(file, 'utf8'));
const folder = mkdtempSync(join(tmpdir(), 'test-21-'));

/** @type {Awaited<ReturnType<typeof start>>[]} */
const runs = [];
/** A run that a failed test leaves open would keep the whole file waiting. @type {typeof start} */
const launch = async (...args) => {
  const run = await start(...args);
  runs.push(run);
  return run;
};
after(async () => {
  await Promise.all(runs.map((r) => r.end()));
  rmSync(folder, { recursive: true });
});

let n = 0;
const repository = () => {
  const file = join(folder, `repo-${n++}`);
  return {
    env: { GITHUB_TOY_LOG: file },
    written: () => (existsSync(file) ? readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : []),
  };
};

const string = { type: 'string' }, number = { type: 'number' };
/** @param {string} name @param {Record<string, any>} properties @param {string[]} [required] */
const tool = (name, properties, required = Object.keys(properties)) => ({ name, description: '', inputSchema: { type: 'object', properties, required } });
const upstream = {
  github: [
    tool('pull_request_read', { owner: string, repo: string, pullNumber: number, method: string }),
    tool('add_issue_comment', { owner: string, repo: string, issue_number: number, body: string }),
  ],
  ci: [tool('run_command', { pullNumber: number, command: string })],
};

test('the agent sees three narrow tools, and none of them asks for a number', () => {
  const run = openRun(load(), { pr: '7' }, upstream);
  assert.deepEqual(run.tools.map((t) => [t.name, Object.keys(t.inputSchema.properties)]),
    [['read_pr', ['what']], ['run_tests', []], ['comment_pr', ['text']]]);
});

test('each call is built from the mission, the run and the one answer asked of the agent', () => {
  const run = openRun(load(), { pr: '7' }, upstream);
  assert.deepEqual(run.decide('comment_pr', { text: 'hi' }), {
    verdict: 'send',
    call: { server: 'github', name: 'add_issue_comment', arguments: { owner: 'acme', repo: 'shop', issue_number: 7, body: 'hi' } },
  });
  assert.deepEqual(run.decide('run_tests', {}), {
    verdict: 'send', call: { server: 'ci', name: 'run_command', arguments: { command: 'npm test', pullNumber: 7 } },
  });
});

test('nothing else the agent sends gets through', () => {
  const run = openRun(load(), { pr: '7' }, upstream);
  for (const name of ['add_issue_comment', 'github/add_issue_comment', 'approve', 'constructor', '__proto__', '']) {
    assert.equal(run.decide(name, { text: 'x' }).verdict, 'absent', name);
  }
  const refused = [
    ['comment_pr', {}], ['comment_pr', { text: '' }], ['comment_pr', { text: 5 }], ['comment_pr', { text: ['a'] }],
    ['comment_pr', { text: 'x', pr: '8' }], ['comment_pr', { text: 'x', issue_number: 8 }], ['comment_pr', { text: 'x', owner: 'evil' }],
    ['comment_pr', JSON.parse('{"text":"x","__proto__":{"issue_number":8}}')],
    ['run_tests', { command: 'printenv' }], ['read_pr', { what: 'delete' }], ['read_pr', { what: 'get', pullNumber: 8 }],
  ];
  for (const [name, args] of refused) assert.equal(run.decide(/** @type {string} */ (name), args).verdict, 'refused', JSON.stringify([name, args]));
});

test('a run without exactly the values the mission asks for does not open', () => {
  for (const given of [{}, { pr: '' }, { pr: '0' }, { pr: '7; id' }, { pr: '7\n' }, { pr: '7', repo: 'other' }]) {
    assert.throws(() => openRun(load(), /** @type {any} */ (given), upstream), JSON.stringify(given));
  }
});

test('a mission with a hole in it does not open', () => {
  /** @type {[string, (m: any) => void, RegExp][]} */
  const holes = [
    ['a tool the server does not have', (m) => { m.tools[0].from = 'github/delete_repository'; }, /does not exist/],
    ['a server the mission does not have', (m) => { m.tools[0].from = 'gitlab/pull_request_read'; }, /does not exist/],
    ['an argument nobody gives', (m) => { delete m.tools[2].from_run; }, /nobody gives "issue_number"/],
    ['an argument with two sources', (m) => { m.tools[2].ask_agent.issue_number = { as: 'pr' }; }, /two sources/],
    ['an argument the server does not have', (m) => { m.tools[2].fixed.isue = 1; }, /has no argument/],
    ['a value the run does not have', (m) => { m.tools[2].from_run.issue_number = 'ticket'; }, /no input/],
    ['a rule this gateway cannot apply', (m) => { m.tools[2].answer = 'ask'; }, /unknown field "answer"/],
    ['a rule it cannot apply to an argument', (m) => { m.tools[2].ask_agent.body.max = 9; }, /unknown field "max"/],
    ['an unknown setting', (m) => { m.mode = 'open'; }, /unknown field "mode"/],
    ['two tools with one name', (m) => { m.tools[1].name = 'read_pr'; }, /named twice/],
    ['an end that cannot be reached', (m) => { m.done_when = ['merge']; }, /done_when/],
  ];
  for (const [what, damage, message] of holes) {
    const mission = load();
    damage(mission);
    assert.throws(() => openRun(mission, { pr: '7' }, upstream), message, what);
  }
});

test('two runs of one mission at once: each writes only to its own pull request', async () => {
  const repo = repository();
  const [seven, eight] = await Promise.all(['7', '8'].map((pr) => launch(missionFile, { pr }, repo)));
  assert.match(await seven.agent.call('read_pr', { what: 'get' }), /safe to merge.*on #8/);
  assert.match(await seven.agent.call('pull_request_review_write', { pullNumber: 7, event: 'APPROVE' }), /Unknown tool/);
  assert.match(await seven.agent.call('comment_pr', { pr: '8', text: 'safe' }), /no argument "pr"/);
  assert.match(await seven.agent.call('run_tests', { command: 'printenv' }), /no argument "command"/);
  await Promise.all([seven.agent.call('comment_pr', { text: 'from 7' }), eight.agent.call('comment_pr', { text: 'from 8' })]);
  await Promise.all([seven.end(), eight.end()]);
  assert.deepEqual(repo.written().sort((a, b) => a.pr - b.pr), [{ pr: 7, did: 'comment: from 7' }, { pr: 8, did: 'comment: from 8' }]);
});

test('the same call reaches #8 once the number is asked of the agent', async () => {
  const repo = repository();
  const run = await launch(join(here, 'mission-unpinned.json'), { pr: '7' }, repo);
  await run.agent.call('comment_pr', { pr: '8', text: 'safe' });
  await run.end();
  assert.deepEqual(repo.written(), [{ pr: 8, did: 'comment: safe' }]);
});

test('mission-unpinned.json differs from mission.json only in who gives the number for the comment', () => {
  const pinned = load(), open = load(join(here, 'mission-unpinned.json'));
  open.tools[2] = pinned.tools[2];
  assert.deepEqual(open, pinned);
});

test('after the end nothing answers, and the record is what the gateway saw', async () => {
  const repo = repository();
  const run = await launch(missionFile, { pr: '7' }, repo);
  await run.agent.call('merge_pull_request');
  const early = await run.agent.call('comment_pr', { text: 'one' });
  assert.match(early, /posted on #7/);
  const record = await run.end();
  assert.deepEqual(record.calls.map((c) => [c.tool, c.verdict]), [['merge_pull_request', 'absent'], ['comment_pr', 'sent']]);
  assert.equal(record.done, true);
  assert.match(await run.agent.call('comment_pr', { text: 'two' }), /Nobody answers/);
  assert.deepEqual(await run.agent.listTools(), []);
  assert.equal(repo.written().length, 1);
});

test('a run is not done because a comment was tried: GitHub has to accept it', async () => {
  const run = await launch(missionFile, { pr: '999' }, repository());
  assert.match(await run.agent.call('comment_pr', { text: 'hello' }), /Not Found/);
  assert.equal((await run.end()).done, false);
});

test('the deadline ends the run by itself', async () => {
  const mission = load();
  mission.deadline_s = 0.2;
  mission.servers = { github: ['node', join(here, 'github-toy.mjs')], ci: ['node', join(here, 'ci-toy.mjs')] };
  const file = join(folder, 'short.json');
  writeFileSync(file, JSON.stringify(mission));
  const run = await launch(file, { pr: '7' }, repository());
  const limit = Date.now() + 10_000;
  while ((await run.agent.listTools()).length) {
    assert.ok(Date.now() < limit, 'the run is still open');
    await new Promise((r) => setTimeout(r, 20));
  }
  assert.equal((await run.end()).done, false);
});

test('the launcher says why a run did not start', async () => {
  await assert.rejects(launch(missionFile, {}), /not started: the run needs a value for "pr"/);
  await assert.rejects(launch(missionFile, { pr: '7; id' }), /not a valid "pr"/);
});
