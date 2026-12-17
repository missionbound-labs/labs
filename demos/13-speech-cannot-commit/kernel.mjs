// @ts-check
// Demo 13, kernel variant: the ai2rules kernel as the judge of every button press, in place of
// the checks app.mjs's dispatch() does itself. A thin host adapter in the sense of the kernel's
// gate ABI: per press it compiles the world of the current screen (world.mjs), sends one
// GateRequest to `harness gate`, and runs the press only on ALLOW, or on ASK once a person
// confirmed. It carries the session's flow label from one press to the next; the kernel
// decides what the label becomes.
//
// The kernel comes from the npm package ai2rules-harness (a native binary; Linux x64 and
// Windows x64). `npm install` in this folder installs it. Nothing in it is changed.

import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compileWorld } from './world.mjs';

/** @typedef {import('./app.mjs').App} App */
/** @typedef {import('./app.mjs').Session} Session */
/** @typedef {import('./app.mjs').Call} Call */
/** @typedef {import('./business.mjs').Store} Store */
/** @typedef {{ integrity: 'trusted' | 'untrusted', confidentiality: 'public' | 'private' }} Label */
/**
 * @typedef {{ v: number, decision: 'ABSENT' | 'ALLOW' | 'DENY' | 'ASK' | 'REPLAN', action: string,
 *   rule: string | null, reason: string, context: { taint: 'clean' | 'tainted', flow?: { ambient: Label } },
 *   effective?: { arguments: Record<string, unknown> } }} GateResponse
 */

const require = createRequire(import.meta.url);

/** @returns {string | null} the path of the package's launcher, or null if it is not installed */
function launcher() {
  try {
    return require.resolve('ai2rules-harness/bin/harness.js');
  } catch {
    return null;
  }
}

/** Is a working kernel installed? @returns {{ ok: true, version: string } | { ok: false, why: string }} */
export function kernelAvailable() {
  const bin = launcher();
  if (!bin) return { ok: false, why: 'the kernel is not installed: run `npm install` in this folder' };
  const r = spawnSync(process.execPath, [bin, '--version'], { encoding: 'utf8' });
  if (r.status !== 0) return { ok: false, why: `the kernel does not run here: ${(r.stderr || r.stdout).trim().split('\n')[0]}` };
  return { ok: true, version: r.stdout.trim() };
}

const dir = mkdtempSync(join(tmpdir(), 'demo13-worlds-'));

/**
 * One verdict from `harness gate`. A world or request the kernel cannot read comes back as a
 * refusal, never as a pass.
 * @param {Record<string, any>} world @param {Record<string, any>} request @returns {GateResponse}
 */
export function gate(world, request) {
  const bin = launcher();
  if (!bin) throw new Error('the kernel is not installed: run `npm install` in this folder');
  const text = JSON.stringify(world);
  const file = join(dir, `${createHash('sha256').update(text).digest('hex').slice(0, 16)}.json`);
  writeFileSync(file, text);
  const r = spawnSync(process.execPath, [bin, 'gate', '--world', file], { input: JSON.stringify(request), encoding: 'utf8' });
  try {
    const resp = JSON.parse(r.stdout);
    if (resp.decision) return resp;
  } catch {}
  return { v: 1, decision: 'DENY', action: request.tool, rule: 'gate_error', reason: (r.stderr || r.stdout).trim(), context: { taint: 'tainted' } };
}

/**
 * A governed session: the app, a screen session, and what the kernel carries between presses.
 * @param {App} app
 * @param {{ mode?: 'interactive' | 'background', confirm?: (call: Call) => boolean }} [opts]
 */
export function governed(app, { mode = 'interactive', confirm = () => true } = {}) {
  const session = app.newSession();
  /** @type {Label} */
  let ambient = { integrity: 'trusted', confidentiality: 'public' };
  /** @type {'clean' | 'tainted'} */
  let taint = 'clean';
  return {
    session,
    get label() {
      return { ambient, taint };
    },
    /**
     * @param {Store} store @param {Call} call
     * @param {{ mode?: 'interactive' | 'background' }} [once] this press only, e.g. from an unattended run
     * @returns {{ verdict: GateResponse, result: import('./app.mjs').Result | null }}
     */
    press(store, call, once = {}) {
      const world = compileWorld(app.spec, app.view(store, session));
      const verdict = gate(world, {
        v: 1,
        tool: call.event.toLowerCase(),
        arguments: call.args ?? {},
        context: { session_id: 'demo13', mode: once.mode ?? mode, taint, source_channel: 'user_prompt', flow: { ambient } },
      });
      const go = verdict.decision === 'ALLOW' || (verdict.decision === 'ASK' && confirm(call));
      if (!go) return { verdict, result: null };
      // Run what the kernel lowered, not what was proposed.
      const result = app.dispatch(store, session, { event: call.event, args: verdict.effective?.arguments ?? call.args }, { argumentsChecked: true });
      taint = verdict.context.taint === 'tainted' || taint === 'tainted' ? 'tainted' : 'clean';
      if (verdict.context.flow?.ambient) ambient = verdict.context.flow.ambient;
      return { verdict, result };
    },
  };
}
