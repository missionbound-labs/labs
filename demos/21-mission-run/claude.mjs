// @ts-check
// One question to the Claude Code of the person at this computer: no tools, none of their settings, nothing kept.

import { spawn } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, win32 } from 'node:path';

/** What Claude Code needs to find its sign-in and the network. API keys and other secrets of this terminal are not passed on. */
const passed = ['PATH', 'HOME', 'USER', 'LOGNAME', 'LANG', 'LC_ALL', 'TMPDIR', 'TEMP', 'TMP', 'CLAUDE_CONFIG_DIR', 'XDG_CONFIG_HOME',
  'HTTPS_PROXY', 'HTTP_PROXY', 'NO_PROXY', 'NODE_EXTRA_CA_CERTS', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'SYSTEMROOT', 'WINDIR',
  'PROGRAMDATA', 'PROGRAMFILES', 'PATHEXT', 'COMSPEC', 'CLAUDE_CODE_GIT_BASH_PATH'];

class NotFound extends Error {}

/** @param {string} file @returns {string | undefined} the text of a file, empty for a program */
const textOf = (file) => {
  try { return !statSync(file).isFile() ? undefined : file.endsWith('.exe') ? '' : readFileSync(file, 'utf8'); } catch { return undefined; }
};

/**
 * The program to start. On Windows npm puts a `claude.cmd` on the PATH, and Node starts a .cmd only through a shell, where the
 * words of a question would be read as commands. So the program behind it is read out of the file and started itself.
 * @param {string} [platform] @param {string} [path] @param {(file: string) => string | undefined} [read] @returns {string[]}
 */
export function findClaude(platform = process.platform, path = process.env.PATH ?? '', read = textOf) {
  if (platform !== 'win32') return ['claude'];
  for (const dir of path.split(';').map((d) => d.replace(/^"(.*)"$/, '$1')).filter((d) => win32.isAbsolute(d))) {
    const exe = win32.join(dir, 'claude.exe');
    if (read(exe) !== undefined) return [exe];
    const target = /"%(?:dp0%|~dp0)\\?([^"%]+\.(exe|[cm]?js))"[ \t]+%\*/i.exec(read(win32.join(dir, 'claude.cmd')) ?? '');
    if (target) return [...(/exe/i.test(target[2]) ? [] : [process.execPath]), win32.join(dir, target[1])];
  }
  throw new NotFound('Claude Code was not found on this computer.');
}

/** @param {string[]} args @param {string} input @param {number} limit milliseconds @param {AbortSignal} [signal] @returns {Promise<string>} */
async function claude(args, input, limit, signal) {
  const [program, ...first] = findClaude();
  const cwd = await mkdtemp(join(tmpdir(), 'demo-21-claude-'));
  try {
    return await new Promise((resolve, reject) => {
      const env = Object.fromEntries(passed.flatMap((k) => (process.env[k] ? [[k, process.env[k]]] : [])));
      const child = spawn(program, [...first, ...args], { cwd, env, windowsHide: true, signal, stdio: ['pipe', 'pipe', 'ignore'] });
      // Not spawn's own `timeout`: that one keeps running when the program never started.
      const timer = setTimeout(() => child.kill(), limit);
      child.on('error', () => clearTimeout(timer)).on('close', () => clearTimeout(timer));
      let out = '';
      child.stdout.setEncoding('utf8').on('data', (chunk) => { out += chunk; if (out.length > 1e6) child.kill(); });
      child.stdin.on('error', () => { /* it ended before it read the question: 'close' says how */ });
      child.on('error', (e) => reject(e.name === 'AbortError' ? e : /** @type {any} */ (e).code === 'ENOENT' ? new NotFound('Claude Code was not found on this computer.') : new Error('Claude Code did not start on this computer.')));
      child.on('close', (code, killed) => (killed ? reject(new Error('Claude Code took too long.')) : code && !out ? reject(new Error('Claude Code ended with an error.')) : resolve(out)));
      child.stdin.end(input);
    });
  } finally {
    // Windows can hold the folder a little longer. That must not cost a good answer.
    await rm(cwd, { recursive: true, force: true, maxRetries: 3 }).catch(() => {});
  }
}

/** Whether Claude Code is here and signed in. It asks no model. @returns {Promise<'ready' | 'signed-out' | 'not-found' | 'failed'>} */
export const stateOf = () => claude(['auth', 'status'], '', 12_000)
  .then((out) => (JSON.parse(out).loggedIn === true ? /** @type {const} */ ('ready') : 'signed-out'))
  .catch((e) => (e instanceof NotFound ? 'not-found' : 'failed'));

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
