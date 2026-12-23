// @ts-check
// One question to the Claude Code of the person at this computer: no tools, none of their settings, nothing kept.

import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** What Claude Code needs to find its sign-in and the network. API keys and other secrets of this terminal are not passed on. */
const passed = ['PATH', 'HOME', 'USER', 'LOGNAME', 'LANG', 'LC_ALL', 'TMPDIR', 'TEMP', 'TMP', 'CLAUDE_CONFIG_DIR', 'XDG_CONFIG_HOME',
  'HTTPS_PROXY', 'HTTP_PROXY', 'NO_PROXY', 'NODE_EXTRA_CA_CERTS', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'SYSTEMROOT', 'WINDIR',
  'PROGRAMDATA', 'PROGRAMFILES', 'PATHEXT', 'COMSPEC', 'CLAUDE_CODE_GIT_BASH_PATH'];

/** @param {string[]} args @param {string} input @param {number} limit milliseconds @param {AbortSignal} [signal] @returns {Promise<string>} */
async function claude(args, input, limit, signal) {
  const cwd = await mkdtemp(join(tmpdir(), 'demo-21-claude-'));
  try {
    return await new Promise((resolve, reject) => {
      const env = Object.fromEntries(passed.flatMap((k) => (process.env[k] ? [[k, process.env[k]]] : [])));
      const child = spawn('claude', args, { cwd, env, windowsHide: true, timeout: limit, signal, stdio: ['pipe', 'pipe', 'ignore'] });
      let out = '';
      child.stdout.setEncoding('utf8').on('data', (chunk) => { out += chunk; if (out.length > 1e6) child.kill(); });
      child.stdin.on('error', () => { /* it ended before it read the question: 'close' says how */ });
      child.on('error', (e) => reject(e.name === 'AbortError' ? e : new Error('Claude Code did not start on this computer.')));
      child.on('close', (code, killed) => (killed ? reject(new Error('Claude Code took too long.')) : code && !out ? reject(new Error('Claude Code ended with an error.')) : resolve(out)));
      child.stdin.end(input);
    });
  } finally {
    await rm(cwd, { recursive: true, force: true, maxRetries: 3 });
  }
}

/** Whether Claude Code is here and signed in. It asks no model. */
export const signedIn = () => claude(['auth', 'status'], '', 12_000).then((out) => JSON.parse(out).loggedIn === true).catch(() => false);

/**
 * @param {string} instructions @param {string} input @param {object} schema of the answer @param {AbortSignal} [signal]
 * @returns {Promise<any>}
 */
export async function ask(instructions, input, schema, signal) {
  const out = await claude(['-p', '--model', 'sonnet', '--tools', '', '--strict-mcp-config', '--setting-sources', '', '--no-session-persistence',
    '--output-format', 'json', '--json-schema', JSON.stringify(schema), '--system-prompt', instructions], input, 120_000, signal);
  /** @type {any} */
  let result;
  try { result = JSON.parse(out); } catch { throw new Error('Claude Code gave no answer that can be read.'); }
  if (result.is_error || !result.structured_output) throw new Error('Claude Code gave no draft. Try it once in your terminal: it may need a sign-in, or your plan may be used up.');
  return result.structured_output;
}
