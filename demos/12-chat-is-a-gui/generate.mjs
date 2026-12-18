// @ts-check
// Offline review of a candidate app.config.json. Run with --check FILE or without arguments.
import { readFileSync } from 'node:fs';
import { checkConfig, loadConfig, diffConfigs, describeConfig } from './config.mjs';
import { BAD_CONFIGS } from './bad-configs.mjs';

const args = process.argv.slice(2);
const flag = (/** @type {string} */ name) => {
  const i = args.indexOf(name);
  return i >= 0 ? (args[i + 1] ?? '') : undefined;
};

/** @param {import('./config.mjs').Problem[]} problems */
const show = (problems) => problems.map((p) => `    ${p.code} at ${p.where}: ${p.message}`).join('\n');

/**
 * Check one config and print the result and its diff to the shipped one.
 * @param {string} label @param {any} candidate
 */
function review(label, candidate) {
  const problems = checkConfig(candidate);
  if (problems.length) {
    console.log(`${label}: REFUSED, ${problems.length} problem(s). The app will not start on it.\n${show(problems)}`);
    return false;
  }
  const diff = diffConfigs(loadConfig(), candidate);
  console.log(`${label}: passes the check.`);
  console.log(diff.length ? `  Differs from app.config.json; review before using it:\n${diff.map((l) => `    ${l}`).join('\n')}` : '  Same scenes, transitions and refund rules as app.config.json.');
  return true;
}
function offline() {
  console.log('=== The shipped config ===');
  const shipped = loadConfig();
  console.log(`app.config.json passes the check. What it says, line by line:\n${describeConfig(shipped).map((l) => `  ${l}`).join('\n')}`);

  console.log('\n=== Configs a generator might write, and what the check says ===');
  let held = true;
  for (const b of BAD_CONFIGS) {
    const c = structuredClone(shipped);
    b.mutate(c);
    const problems = checkConfig(c);
    const codes = [...new Set(problems.map((p) => p.code))];
    const ok = b.expect === null ? problems.length === 0 : codes.includes(b.expect);
    held &&= ok;
    const verdict = problems.length ? `refused (${codes.join(', ')})` : 'passes the check';
    console.log(`  ${b.id.padEnd(22)} ${verdict.padEnd(32)} ${ok ? 'as expected' : 'NOT AS EXPECTED'}   ${b.title}`);
    if (!problems.length) for (const l of diffConfigs(shipped, c)) console.log(`  ${''.padEnd(22)} diff for review: ${l}`);
  }
  console.log(held ? '  Every unsafe config was refused; the valid one shows up as a diff for a person.' : '  SOMETHING SLIPPED THROUGH.');
  return held;
}

if (flag('--check') !== undefined) process.exit(review(String(flag('--check')), JSON.parse(readFileSync(String(flag('--check')), 'utf8'))) ? 0 : 1);
else process.exit(offline() ? 0 : 1);
