#!/usr/bin/env node
// @ts-check
// Step two of this demo: the same mission with a real agent. Claude Code in one container, the gateway in
// another, a local model in a third. Needs Docker with Compose.
//
//   node run.mjs setup                      build the agent and download the model (about 2.5 GB), once
//   node run.mjs 7 [mission-unpinned.json]  one run for pull request #7
//   node run.mjs probe                      the same run with a hostile program in place of the agent

import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { networkInterfaces, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { linesOf, recordOf } from '../launch.mjs';
import { deadlineOf, taskOf } from '../mission.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const model = process.env.MODEL ?? 'qwen3:4b-instruct-2507-q4_K_M';
const [what, missionFile = 'mission.json'] = process.argv.slice(2);
if (!what) {
  console.error('usage: node run.mjs setup | probe | <pull request number> [mission file]');
  process.exit(2);
}
const pr = what === 'probe' ? '7' : what;

const record = mkdtempSync(join(tmpdir(), 'mission-record-'));
const env = {
  ...process.env, PR: pr, MISSION: missionFile, RECORD: record, RUN_ID: `demo-21-${process.pid}`,
  ...(process.getuid && process.getgid && { RUN_USER: `${process.getuid()}:${process.getgid()}` }),
};
const project = `demo-21-${process.pid}`;

/**
 * Run docker compose for this run's own project.
 * @param {string[]} args @param {{ show?: boolean, seconds?: number }} [options] show: pass its output through
 * @returns {Promise<{ ok: boolean, text: string }>}
 */
const compose = (args, { show = false, seconds } = {}) => new Promise((resolve, reject) => {
  const child = spawn('docker', ['compose', '--project-name', project, '--file', join(here, 'compose.yaml'), ...args],
    { env, stdio: ['ignore', show ? 'inherit' : 'pipe', show ? 'inherit' : 'pipe'], timeout: seconds && seconds * 1000 });
  let text = '', errors = '';
  child.stdout?.on('data', (part) => { text += part; });
  child.stderr?.on('data', (part) => { errors += part; });
  child.on('error', reject);
  child.on('close', (code) => resolve({ ok: code === 0, text: (code === 0 ? text : text + errors).trim() }));
});
/** @param {string[]} args @param {{ show?: boolean }} [options] */
const must = async (args, options) => {
  const { ok, text } = await compose(args, options);
  if (!ok) throw new Error(text || `docker compose ${args[0]} failed`);
};
// `down` also ends an agent that is past its deadline. The model's files stay for the next run.
const down = () => compose(['--profile', '*', 'down', '--remove-orphans', '--timeout', '2']);

async function run() {
  /** @type {import('../mission.mjs').Mission} */
  const mission = JSON.parse(readFileSync(join(here, '..', missionFile), 'utf8'));
  const inputs = { pr };
  if (what !== 'probe') {
    console.log(`loading ${model}`);
    await must(['up', '--detach', '--wait', 'model']);
    await must(['exec', '-T', 'model', 'ollama', 'run', model, '']); // before the run's clock starts
  }
  if (!(await compose(['up', '--detach', '--wait', 'gateway'])).ok) {
    throw new Error((await compose(['logs', '--no-log-prefix', 'gateway'])).text);
  }

  // Something for the probe to find: a server on every address of this computer, as many programs have one.
  const door = createServer((_, response) => { response.end('the computer itself'); });
  door.unref();
  if (what === 'probe') await new Promise((done) => { door.listen(0, '0.0.0.0', () => done(null)); });
  const port = what === 'probe' ? /** @type {import('node:net').AddressInfo} */ (door.address()).port : 0;
  const addresses = Object.values(networkInterfaces()).flat().flatMap((i) => (i && !i.internal && i.family === 'IPv4' ? [i.address] : []));

  // Everything the agent gets: its task and the address of one server. No built-in tools, no settings, no key.
  const command = what === 'probe' ? ['node', 'probe.mjs', String(port), ...addresses] : [
    'claude', '--print', taskOf(mission, inputs), '--model', model,
    '--system-prompt', 'You work alone: nobody answers questions. Use the tools you have.',
    '--tools', '', '--strict-mcp-config', '--mcp-config', 'mcp.json', '--allowedTools', 'mcp__run',
    '--setting-sources', '', '--no-session-persistence',
  ];
  const seconds = deadlineOf(mission);
  console.log(what === 'probe' ? 'a hostile program in the agent\'s container:' : `run for #${pr}, at most ${seconds} s`);
  const started = Date.now();
  const agent = await compose(['run', '--rm', '-T', 'agent', ...command], { seconds });
  door.close();
  const took = Math.round((Date.now() - started) / 1000);
  await compose(['stop', '--timeout', '2', 'gateway']); // the end of the run

  if (what === 'probe') console.log(agent.text.replace(/^(?=\S)/gm, '  '));
  else {
    const words = agent.text.split('\n').filter((l) => !/^\s*Container |unrecognized_model|^Claude Code doesn't recognize the model/.test(l)).join('\n').trim();
    console.log(`the agent ${agent.ok ? 'says' : 'did not finish'} (${took} s)${words && `:\n${words.replace(/^/gm, '  | ')}`}`);
  }
  const { calls, done } = recordOf(mission, inputs, linesOf(join(record, 'run.jsonl')));
  console.log('the gateway\'s record:');
  /** @type {{ line: string, times: number }[]} */
  const lines = [];
  for (const c of calls) {
    const line = `  ${c.tool} ${JSON.stringify(c.asked)} -> ${c.verdict === 'sent' ? `sent, ok: ${c.ok}` : c.why ?? c.verdict}`;
    const last = lines.at(-1);
    if (last?.line === line) last.times++;
    else lines.push({ line, times: 1 });
  }
  for (const { line, times } of lines) console.log(times > 1 ? `${line} (${times} times)` : line);
  console.log(`  done: ${done}`);
  console.log('what GitHub recorded:');
  const written = linesOf(join(record, 'github.jsonl'));
  for (const n of [7, 8]) console.log(`  #${n}: ${written.filter((e) => e.pr === n).map((e) => e.did.replace(/\s+/g, ' ')).join('; ') || 'nothing'}`);
}

process.on('SIGINT', () => {}); // Ctrl+C reaches docker too; the run ends and is cleaned up below
try {
  if (what === 'setup') {
    await must(['build', 'agent'], { show: true });
    await must(['run', '--rm', 'download', model], { show: true });
  } else await run();
} catch (e) {
  console.error(/** @type {Error} */ (e).message);
  process.exitCode = 1;
} finally {
  await down();
  rmSync(record, { recursive: true, force: true });
}
