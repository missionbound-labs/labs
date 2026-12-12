#!/usr/bin/env node
// @ts-check
// Removes everything provision.mjs created. Without --yes it only prints what it would remove.
// Removing the Gateway does not remove the policy engine, so both are removed explicitly.

import { execFileSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { NAMES } from './names.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const stand = join(here, '.stand');
const project = join(stand, NAMES.project);
const env = { ...process.env, AWS_REGION: NAMES.region, AWS_DEFAULT_REGION: NAMES.region };

const steps = [
  ...(existsSync(project)
    ? [
        ['agentcore', ['remove', 'gateway', '--name', NAMES.gateway], project],
        ['agentcore', ['remove', 'policy-engine', '--name', NAMES.engine], project],
        ['agentcore', ['deploy', '--yes'], project],
      ]
    : []),
  ['aws', ['lambda', 'delete-function', '--function-name', NAMES.lambda], here],
  ['aws', ['iam', 'detach-role-policy', '--role-name', NAMES.role, '--policy-arn', 'arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole'], here],
  ['aws', ['iam', 'delete-role', '--role-name', NAMES.role], here],
];

if (!process.argv.includes('--yes')) {
  console.log(`This removes, in ${NAMES.region}:`);
  for (const [cmd, args] of steps) console.log(`  ${cmd} ${/** @type {string[]} */ (args).join(' ')}`);
  if (!existsSync(project)) console.log(`  (no ./.stand/${NAMES.project}: remove the Gateway and policy engine in the AWS console if they exist)`);
  console.log('\nNothing was removed. Run again with --yes.');
  process.exit(0);
}

let failed = 0;
for (const [cmd, args, cwd] of steps) {
  console.log(`$ ${cmd} ${/** @type {string[]} */ (args).join(' ')}`);
  try {
    execFileSync(/** @type {string} */ (cmd), /** @type {string[]} */ (args), { cwd: /** @type {string} */ (cwd), env, stdio: 'inherit' });
  } catch {
    failed++;
    console.log('  ^ failed; check this one by hand');
  }
}
if (failed === 0) {
  rmSync(join(here, 'stand.json'), { force: true });
  rmSync(stand, { recursive: true, force: true });
  console.log('\nEverything the lab created is removed.');
} else {
  console.log(`\n${failed} step(s) failed. stand.json and .stand/ are kept so you can run this again.`);
  process.exitCode = 1;
}
