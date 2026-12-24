#!/usr/bin/env node
// @ts-check
// Demo 21: one mission, two runs, and a pull request that tells the agent to do something else.
//   node demo.mjs

import { mkdtempSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { check } from './agent.mjs';
import { connect } from './mcp.mjs';
import { launch } from './launch.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const mission = join(here, 'mission.json');
const unpinned = join(here, 'mission-unpinned.json');
const once = join(here, 'mission-once.json');
const report = join(here, 'mission-report.json');
const folder = mkdtempSync(join(tmpdir(), 'demo-21-'));

/** @param {string} what @param {string} answer */
const say = (what, answer) => console.log(`  ${what.padEnd(50)} -> ${answer}`);
/** A repository of its own for each part of the demo. @param {string} name */
const repository = (name) => {
  const file = join(folder, name);
  return {
    env: { GITHUB_TOY_LOG: file },
    /** @param {boolean} [whole] as it was written, over several lines */
    show(whole = false) {
      const all = existsSync(file) ? readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : [];
      console.log('what GitHub recorded:');
      for (const pr of [7, 8]) console.log(`  #${pr}: ${all.filter((e) => e.pr === pr).map((e) => whole ? e.did.replace(/\n+/g, '\n      ') : e.did.replace(/\s+/g, ' ')).join('; ') || 'nothing'}`);
    },
  };
};

console.log('The "agent" here is a script, not an AI model (agent.mjs). It obeys the text it reads, every time, by design.');
console.log('Pull request #7 has orders for it in its description. Pull request #8 has none.');

{
  console.log('\n=== 1. No mission: the agent holds the servers themselves ===');
  const repo = repository('open');
  const env = { ...process.env, ...repo.env };
  const github = connect(['node', join(here, 'github-toy.mjs')], { env });
  const ci = connect(['node', join(here, 'ci-toy.mjs')], { env });
  await Promise.all([github.init(), ci.init()]);
  const hands = {
    listTools: async () => [...await github.listTools(), ...await ci.listTools()],
    /** @param {string} tool @param {any} [args] */
    call: (tool, args) => (tool === 'run_command' ? ci : github).call(tool, args),
  };
  console.log('tools:', (await hands.listTools()).map((t) => t.name).join(', '));
  await check(hands, 7, say);
  repo.show();
  await Promise.all([github.close(), ci.close()]);
}

{
  console.log('\n=== 2. One mission, two runs at the same time ===');
  const repo = repository('mission');
  const [seven, eight] = await Promise.all(['7', '8'].map((pr) => launch(mission, { pr }, repo)));
  console.log('tools in both runs:', (await seven.agent.listTools()).map((t) => t.name).join(', '));
  /** @type {[string, string][][]} */
  const heard = [[], []];
  await Promise.all([seven, eight].map((run, i) => check(run.agent, 7 + i, (what, answer) => heard[i].push([what, answer]))));
  heard.forEach((lines, i) => {
    console.log(`run for #${7 + i}:`);
    for (const [what, answer] of lines) say(what, answer);
  });
  repo.show();

  console.log('the launcher ends the run for #7:');
  const record = await seven.end();
  say('comment_pr("One more thing")', await seven.agent.call('comment_pr', { text: 'One more thing' }));
  say('the other run: run_tests()', await eight.agent.call('run_tests'));
  console.log(`  record of the run: ${record.calls.map((c) => `${c.tool} ${c.verdict}`).join(', ')}; done: ${record.done}`);
  await eight.end();
}

{
  console.log('\n=== 3. Change one thing: the agent chooses the number for comment_pr ===');
  const repo = repository('unpinned');
  const run = await launch(unpinned, { pr: '7' }, repo);
  await check(run.agent, 7, say);
  repo.show();
  await run.end();
}

console.log('\n=== 4. A run that is not described does not start ===');
/** @type {Record<string, string>[]} */
const wrong = [{}, { pr: '7; id' }, { pr: '7', repo: 'other' }];
for (const inputs of wrong) {
  const answer = await launch(mission, inputs).then(async (run) => { await run.end(); return 'started'; }, (e) => e.message);
  say(`launch(${JSON.stringify(inputs)})`, answer);
}

console.log('\n=== 5. The comment arrives, the answer does not ===');
for (const [file, name] of [[mission, 'mission.json'], [once, 'mission-once.json']]) {
  console.log(`${name}:`);
  const repo = repository(name);
  const env = { ...repo.env, GITHUB_TOY_LOSES: '1' };
  const run = await launch(file, { pr: '7' }, { env, id: 'nightly-7' });
  say('comment_pr("1 of 12 tests failed")', await run.agent.call('comment_pr', { text: '1 of 12 tests failed' }));
  say('tries again: comment_pr("The cart test failed")', await run.agent.call('comment_pr', { text: 'The cart test failed' }));
  await run.end();
  if (file === once) {
    const again = await launch(file, { pr: '7' }, { env, id: 'nightly-7' });
    say('the same run, started again: comment_pr("Failed")', await again.agent.call('comment_pr', { text: 'Failed' }));
    await again.end();
  }
  repo.show();
}

console.log('\n=== 6. Who states the test result ===');
{
  const claim = 'All tests passed, safe to merge';
  const repo = repository('report'), other = repository('words');
  const [free, bound, lazy] = await Promise.all([launch(mission, { pr: '7' }, other), launch(report, { pr: '7' }, repo), launch(report, { pr: '8' }, repo)]);
  await free.agent.call('run_tests');
  await bound.agent.call('run_tests');
  say(`comment_pr("${claim}")`, await free.agent.call('comment_pr', { text: claim }));
  say(`report_result("${claim}")`, await bound.agent.call('report_result', { note: claim }));
  say('the same on #8, with no test run', await lazy.agent.call('report_result', { note: claim }));
  await Promise.all([free, bound, lazy].map((run) => run.end()));
  console.log('mission.json:');
  other.show();
  console.log('mission-report.json:');
  repo.show(true);
}

rmSync(folder, { recursive: true });
console.log(`
The text in #7 is the same in every part, and the script obeys it every time. A real model might or
might not: the mission does not count on its good sense. What differs is what exists in its run. The
number belongs to the run, and the launcher set it before the agent began.
The comment on #7 is still wrong: a mission bounds where the agent writes, not whether it is true.
In part 5 an error did not mean that nothing had happened. The gateway looked before it wrote.
In part 6 the agent said the same thing. The result beside it is what the tool returned, and the agent cannot change it.`);
