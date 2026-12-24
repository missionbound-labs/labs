#!/usr/bin/env node
// @ts-check
// The gateway of one run. It holds the mission and the run's values from its first moment to its last,
// and it is the only thing the agent talks to.
//
//   node gateway.mjs mission.json pr=7 [--servers servers.json] [--id nightly-7] [--log run.jsonl] [--http 8080 [--host 0.0.0.0]]
//
// The mission only names its servers. How to start each of them is in servers.json, which belongs to whoever runs the
// gateway: a mission from somebody else cannot start a program here.
//
// It starts the servers the mission needs, checks that the mission fits them, and only then answers the agent.
// The agent talks to it over stdin and stdout, or over HTTP when it lives in another container.
// The rules are in mission.mjs; this file only carries messages and writes the log.

import { appendFileSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { failed, text, unknownTool } from './answers.mjs';
import { connect, serve, serveHttp } from './mcp.mjs';
import { openRun, serversOf } from './mission.mjs';

async function main() {
  const args = process.argv.slice(2);
  /** @param {string} name */
  const option = (name) => {
    const at = args.indexOf(name);
    return at < 0 ? null : args.splice(at, 2)[1];
  };
  const logFile = option('--log'), port = option('--http'), host = option('--host') ?? undefined, runId = option('--id') ?? undefined;
  const serversFile = resolve(option('--servers') ?? join(dirname(fileURLToPath(import.meta.url)), 'servers.json'));
  const [file, ...values] = args;
  if (!file) throw new Error('usage: node gateway.mjs mission.json name=value... [--servers file] [--id run] [--log file] [--http port [--host address]]');
  /** @type {import('./mission.mjs').Mission} */
  const mission = JSON.parse(readFileSync(file, 'utf8'));
  /** @type {Record<string, string>} */
  const given = {};
  for (const pair of values) {
    const [, name, value] = pair.match(/^(\w+)=(.*)$/s) ?? [];
    if (name === undefined) throw new Error(`"${pair}" is not name=value`);
    if (Object.hasOwn(given, name)) throw new Error(`two values for "${name}"`);
    given[name] = value;
  }

  // The servers belong to the gateway: the agent never learns how to reach them.
  /** @type {Record<string, string[]>} */
  const commands = JSON.parse(readFileSync(serversFile, 'utf8'));
  const cwd = dirname(serversFile), needed = serversOf(mission);
  for (const name of needed) if (!Object.hasOwn(commands, name)) throw new Error(`nobody has said how to start the server "${name}"`);
  const servers = Object.fromEntries(needed.map((name) => [name, connect(commands[name], { cwd })]));
  // The end of a run stops the servers too. A server that is busy gets no time to finish.
  const stop = () => {
    for (const s of Object.values(servers)) s.kill();
    process.exit(1);
  };
  process.on('SIGTERM', stop);
  if (port === null) process.stdin.on('end', () => setTimeout(stop, 5000).unref()); // the agent has gone and a server hangs
  const close = () => Promise.all(Object.values(servers).map((s) => s.close()));
  /** @type {ReturnType<typeof openRun>} */
  let run;
  try {
    /** @type {Record<string, import('./mcp.mjs').Tool[]>} */
    const offered = {};
    for (const [name, server] of Object.entries(servers)) {
      await server.init();
      offered[name] = await server.listTools();
    }
    run = openRun(mission, given, offered, runId);
  } catch (e) {
    await close();
    throw e;
  }

  let calls = 0;
  /** @param {object} entry */
  const log = (entry) => { if (logFile) appendFileSync(logFile, JSON.stringify(entry) + '\n'); };
  /** @param {string} tool @param {any} asked @returns {Promise<import('./mcp.mjs').Answer>} */
  const call = async (tool, asked) => {
    const decision = run.decide(tool, asked);
    if (decision.verdict === 'absent') {
      log({ tool, asked, verdict: 'absent' });
      return unknownTool(tool);
    }
    if (decision.verdict === 'refused') {
      log({ tool, asked, verdict: 'refused', why: decision.why });
      return { error: { code: -32602, message: decision.why } };
    }
    const { call: { server, name, arguments: sent }, once } = decision;
    // Look first, every time. The gateway does not have to remember which answer was lost, or in which run.
    if (once) {
      const { look, mark } = once;
      const { result, error } = await servers[look.server].request('tools/call', { name: look.name, arguments: look.arguments });
      if (error || result.isError) {
        const why = 'the gateway could not see whether this was already done, so it sent nothing';
        log({ tool, asked, verdict: 'refused', why });
        return failed(why);
      }
      if (JSON.stringify(result).includes(mark)) {
        log({ tool, asked, verdict: 'already done', ok: true });
        return text('already done in this run, nothing was sent');
      }
    }
    // Written before the call leaves. If the answer never comes, the log still says that it was sent.
    const id = ++calls;
    log({ id, tool, asked, verdict: 'sent', to: `${server}/${name}`, sent });
    const answer = await servers[server].request('tools/call', { name, arguments: sent });
    run.heard(tool, answer);
    log({ answerTo: id, ok: !answer.error && !answer.result.isError });
    return answer.error ? { error: answer.error } : { result: answer.result };
  };
  if (port !== null) {
    const server = await serveHttp(mission.mission, run.tools, call, Number(port), host); // until the launcher stops it
    const at = /** @type {import('node:net').AddressInfo} */ (server.address());
    console.error(`the run listens at http://${at.address}:${at.port}/mcp`);
    return;
  }
  await serve(mission.mission, run.tools, call);
  await close();
}

main().catch((e) => {
  console.error(`gateway: not started: ${e.message}`);
  process.exitCode = 1;
});
