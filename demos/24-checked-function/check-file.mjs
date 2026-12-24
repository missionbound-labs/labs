#!/usr/bin/env node
// @ts-check
// Checks a function of yours, or of your coding agent:  node check-file.mjs functions/answer_ticket.js
// Exit code 0: accepted. 1: refused. 2: there is nothing to check.

import { readFile } from 'node:fs/promises';
import { check, explain } from './check.mjs';

const file = process.argv[2];
if (!file) {
  console.error('Usage: node check-file.mjs <file> [labels.json] [sources.json]');
  process.exit(2);
}
try {
  const labels = JSON.parse(await readFile(process.argv[3] ?? new URL('labels.json', import.meta.url), 'utf8'));
  const sources = JSON.parse(await readFile(process.argv[4] ?? new URL('sources.json', import.meta.url), 'utf8'));
  const verdict = check(await readFile(file, 'utf8'), labels, sources);
  if (verdict.ok) {
    const { fn, label, tools } = verdict;
    console.log(`Accepted: ${fn.name}(${fn.params.join(', ')})`);
    console.log(`  calls ${tools.join(', ') || 'no tool'}`);
    console.log(`  reads outside text: ${label.reads_outside ? 'yes' : 'no'}; acts outside: ${label.acts_outside ? 'yes' : 'no'}`);
  } else {
    process.exitCode = 1;
    console.log('Refused');
    if (verdict.error) console.log(`  line ${verdict.error.line}: ${verdict.error.message}`);
    for (const finding of verdict.findings) console.log(explain(finding).map((step) => `  ${step}`).join('\n'));
  }
} catch (e) {
  console.error(/** @type {Error} */ (e).message);
  process.exitCode = 2;
}
