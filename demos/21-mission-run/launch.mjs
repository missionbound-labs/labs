// @ts-check
// The launcher: whoever starts the work. It picks the mission and the run's values, hands the agent
// a connection to a gateway where both are already settled, and ends the run. The agent has no call
// for any of this.

import { mkdtempSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { connect } from './mcp.mjs';
import { deadlineOf, originsOf, taskOf } from './mission.mjs';

const gateway = join(dirname(fileURLToPath(import.meta.url)), 'gateway.mjs');

/**
 * @param {string} missionFile @param {Record<string, string>} inputs
 * @param {{ env?: NodeJS.ProcessEnv }} [options] env: extra variables for the gateway and its servers
 */
export async function launch(missionFile, inputs, { env = {} } = {}) {
  /** @type {import('./mission.mjs').Mission} */
  const mission = JSON.parse(readFileSync(missionFile, 'utf8'));
  const deadline = deadlineOf(mission);
  const folder = mkdtempSync(join(tmpdir(), 'mission-run-'));
  const logFile = join(folder, 'run.jsonl');
  const values = Object.entries(inputs).map(([name, value]) => `${name}=${value}`);
  const line = connect(['node', gateway, missionFile, ...values, '--log', logFile], { env: { ...process.env, ...env }, quiet: true });
  const timer = setTimeout(() => line.stop(), deadline * 1000);
  try {
    await line.init();
  } catch (e) {
    clearTimeout(timer);
    await line.stop();
    rmSync(folder, { recursive: true });
    throw e;
  }

  /** @type {Promise<{ mission: string, inputs: Record<string, string>, calls: any[], done: boolean }> | undefined} */
  let record;
  return {
    /** Everything the agent gets: its task, and one server. */
    agent: {
      task: taskOf(mission, inputs),
      listTools: line.listTools,
      call: line.call,
      /** Only for the script that plays the agent here, see agent.mjs. A model needs no such thing. */
      origins: originsOf(mission),
    },
    /** End the run. The record comes from the gateway's log, not from what the agent says it did. */
    end: () => record ??= (async () => {
      clearTimeout(timer);
      await line.stop();
      const lines = existsSync(logFile) ? readFileSync(logFile, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : [];
      // A call that was sent and has no answer in the log may have been done or not.
      const calls = lines.filter((l) => l.verdict).map(({ id, ...call }) => (
        call.verdict === 'sent' ? { ...call, ok: lines.find((l) => l.answerTo === id)?.ok ?? 'unknown' } : call));
      rmSync(folder, { recursive: true });
      const done = mission.done_when.every((name) => calls.some((c) => c.tool === name && c.ok === true));
      return { mission: mission.mission, inputs, calls, done };
    })(),
  };
}
