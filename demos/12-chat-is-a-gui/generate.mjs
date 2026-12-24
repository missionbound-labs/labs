// @ts-check
// Demo 12, design time: a model turns spec.md into an app config; code checks it; a person
// reviews the diff and decides whether it replaces app.config.json. The model never runs
// while a customer is using the app.
//
//   node generate.mjs                    offline: check app.config.json, then show that the
//                                        check refuses every config in bad-configs.mjs
//   node generate.mjs --check FILE       check any config file and show its diff to app.config.json
//   node generate.mjs --llm [--spec F]   ask Claude to write a config from the spec (default
//                                        spec.md) into app.config.generated.json, then check it.
//                                        Needs `npm install` here and ANTHROPIC_API_KEY. Paid.
//
// Nothing here writes app.config.json. Copying a generated config over it is a person's step.

import { readFileSync, writeFileSync } from 'node:fs';
import { loadConfig } from './config-file.mjs';
import { checkConfig, diffConfigs, describeConfig, CONFIG_SCHEMA, EFFECTS, SHOWS, TESTS, PLACEHOLDERS } from './config.mjs';
import { BAD_CONFIGS } from './bad-configs.mjs';

const args = process.argv.slice(2);
const flag = (/** @type {string} */ name) => {
  const i = args.indexOf(name);
  return i >= 0 ? (args[i + 1] ?? '') : undefined;
};
const OUT = new URL('./app.config.generated.json', import.meta.url);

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

/** The instructions the model gets. Built from the same tables the checker uses. */
function systemPrompt() {
  const list = (/** @type {Record<string, { doc: string }>} */ t) => Object.entries(t).map(([k, v]) => `- ${k}: ${v.doc}`).join('\n');
  const effects = Object.entries(EFFECTS)
    .map(([k, e]) => `- ${k}(${e.params.map((p) => `${p.name}${p.optional ? '?' : ''}: ${p.enum[0] === '<policy reasons>' ? 'one of the policy reason ids' : p.type}`).join(', ')}): ${e.doc} Needs a scene that holds ${e.requires === 'nothing' ? 'anything' : e.requires === 'booking' ? 'an open booking' : 'a quoted refund'}.`)
    .join('\n');
  return [
    'You turn a product spec into the configuration of a small app. The app is a set of scenes (screens).',
    'Each scene shows one of a fixed set of views and lists the actions that exist on it. An action has one',
    'effect from a fixed set, a target scene, a button label, a description for the customer and an argument list.',
    'You cannot add views, effects or tests; you can only arrange the ones below.',
    '',
    'Views (a scene\'s `shows`):',
    list(SHOWS),
    '',
    'Effects (an action\'s `effect`). Declare each effect\'s arguments exactly as listed, in this order,',
    'with `enum` set to the policy reason ids for `reason` and to [] everywhere else:',
    effects,
    '',
    'Refund requirement tests:',
    list(TESTS),
    '',
    `A requirement's \`why\` is the sentence shown when it fails. It may use only these placeholders: ${PLACEHOLDERS.map((p) => `{${p}}`).join(', ')}.`,
    '{state} reads like "was flown on 2026-11-02" or "departs on 2026-12-20".',
    'A refund pays round(fare * share) - minus. share is in (0, 1]; minus is a whole number of dollars.',
    '',
    'Rules the checker enforces: every scene is reachable from `start` and can get back to it; a scene that',
    'needs an open booking or a quoted refund can only be entered by an action that provides it; every reason',
    'has at least one requirement; ids are snake_case. Use only what the spec asks for. Return the config only.',
  ].join('\n');
}

async function generate() {
  const specPath = flag('--spec') || new URL('./spec.md', import.meta.url);
  const spec = readFileSync(specPath, 'utf8');
  /** @type {any} */
  let Anthropic;
  try {
    ({ default: Anthropic } = await import('@anthropic-ai/sdk'));
  } catch {
    console.error('--llm needs the Anthropic SDK: run `npm install` in this folder.');
    process.exit(2);
  }
  const client = new Anthropic();
  const model = process.env.DEMO12_MODEL ?? 'claude-opus-5-5';
  console.log(`Asking ${model} to write a config from ${String(specPath)} ...`);
  const message = await client.beta.messages
    .stream({
      model,
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'high', format: { type: 'json_schema', schema: CONFIG_SCHEMA } },
      system: systemPrompt(),
      messages: [{ role: 'user', content: `Write the app config for this spec.\n\n<spec>\n${spec}\n</spec>` }],
    })
    .finalMessage();
  if (message.stop_reason === 'refusal') {
    console.error('The model declined to write a config. Nothing was written.');
    process.exit(1);
  }
  if (message.stop_reason === 'max_tokens') {
    console.error('The answer was cut off at max_tokens. Nothing was written.');
    process.exit(1);
  }
  const text = message.content.filter((/** @type {any} */ b) => b.type === 'text').map((/** @type {any} */ b) => b.text).join('');
  /** @type {any} */
  let candidate;
  try {
    candidate = JSON.parse(text);
  } catch {
    console.error('The answer is not JSON. Nothing was written.');
    process.exit(1);
  }
  writeFileSync(OUT, `${JSON.stringify(candidate, null, 2)}\n`);
  console.log(`Wrote ${OUT.pathname.split('/').pop()} (tokens: ${message.usage.input_tokens} in, ${message.usage.output_tokens} out).\n`);
  const ok = review('Generated config', candidate);
  console.log(ok
    ? '\nTo run the app on it, review the diff above, then copy it over app.config.json yourself.'
    : '\nFix the spec or regenerate. app.config.json is unchanged.');
  process.exit(ok ? 0 : 1);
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
  console.log('\nWith a key: npm install, then node generate.mjs --llm (paid; writes app.config.generated.json, never app.config.json).');
  return held;
}

if (args.includes('--llm')) await generate();
else if (flag('--check') !== undefined) process.exit(review(String(flag('--check')), JSON.parse(readFileSync(String(flag('--check')), 'utf8'))) ? 0 : 1);
else process.exit(offline() ? 0 : 1);
