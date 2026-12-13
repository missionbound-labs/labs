#!/usr/bin/env node
// @ts-check
// Builds the lab's stand in YOUR AWS account (us-east-1). Without --yes it only prints the plan.
//   node provision.mjs          print the plan
//   node provision.mjs --yes    build it, then write stand.json for demo.mjs
// Remove everything afterwards with: node destroy.mjs --yes

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { findGateway, fillTemplate, makeZip } from './lib.mjs';
import { NAMES } from './names.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const stand = join(here, '.stand');
const project = join(stand, NAMES.project);
const env = { ...process.env, AWS_REGION: NAMES.region, AWS_DEFAULT_REGION: NAMES.region };

const plan = `This creates, in the AWS account of your current AWS CLI credentials, region ${NAMES.region}:
  1. IAM role ${NAMES.role} (lets the Lambda write logs)
  2. Lambda ${NAMES.lambda}, the refund tool (moves no money)
  3. With the AgentCore CLI, in ./.stand/${NAMES.project}:
     Gateway ${NAMES.gateway} with NO inbound authorization, target ${NAMES.target},
     policy engine ${NAMES.engine} in ENFORCE mode, policies ${NAMES.policies.join(' and ')}
  4. stand.json with the Gateway URL for demo.mjs
AgentCore Gateway, Policy and Lambda are billed by use; this demo makes a few dozen calls.
The Gateway has no authorization: anyone who learns its URL can call it until you run destroy.mjs.`;

if (!process.argv.includes('--yes')) {
  console.log(plan);
  console.log('\nNothing was created. Run again with --yes to build it.');
  process.exit(0);
}

/** @param {string} cmd @param {string[]} args @param {{ cwd?: string, quiet?: boolean }} [opts] */
function run(cmd, args, opts = {}) {
  console.log(`$ ${cmd} ${args.join(' ')}`);
  return execFileSync(cmd, args, { cwd: opts.cwd ?? here, env, encoding: 'utf8', stdio: opts.quiet ? ['ignore', 'pipe', 'pipe'] : 'inherit' });
}
/** @param {string} cmd @param {string[]} args */
function tryRun(cmd, args) {
  try {
    return execFileSync(cmd, args, { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch {
    return null;
  }
}
/** @param {string} what */
function stop(what) {
  console.error(`\nSTOPPED: ${what}`);
  process.exit(1);
}

// 0. What is needed
const nodeMajor = Number(process.versions.node.split('.')[0]);
if (nodeMajor < 20) stop(`Node.js 20+ is needed, this is ${process.versions.node}.`);
if (!tryRun('aws', ['--version'])) stop('the AWS CLI is not installed.');
if (!tryRun('agentcore', ['--version'])) stop('the AgentCore CLI is not installed (npm install -g @aws/agentcore).');
const identity = tryRun('aws', ['sts', 'get-caller-identity', '--output', 'json']);
if (!identity) stop('the AWS CLI has no working credentials. Sign in (aws configure or aws sso login) and run again.');
const account = JSON.parse(/** @type {string} */ (identity)).Account;
console.log(`AWS account ${account}, region ${NAMES.region}`);
mkdirSync(stand, { recursive: true });

// 1. IAM role for the Lambda
if (!tryRun('aws', ['iam', 'get-role', '--role-name', NAMES.role])) {
  const trust = join(stand, 'lambda-trust.json');
  writeFileSync(trust, JSON.stringify({
    Version: '2012-10-17',
    Statement: [{ Effect: 'Allow', Principal: { Service: 'lambda.amazonaws.com' }, Action: 'sts:AssumeRole' }],
  }));
  run('aws', ['iam', 'create-role', '--role-name', NAMES.role, '--assume-role-policy-document', `file://${trust}`], { quiet: true });
  run('aws', ['iam', 'attach-role-policy', '--role-name', NAMES.role, '--policy-arn', 'arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole']);
}
const roleArn = `arn:aws:iam::${account}:role/${NAMES.role}`;

// 2. The refund Lambda
let fn = tryRun('aws', ['lambda', 'get-function', '--function-name', NAMES.lambda, '--output', 'json']);
if (!fn) {
  const zip = join(stand, 'refund.zip');
  writeFileSync(zip, makeZip([{ name: 'index.mjs', data: readFileSync(join(here, 'lambda', 'index.mjs')) }]));
  const args = ['lambda', 'create-function', '--function-name', NAMES.lambda, '--runtime', 'nodejs20.x',
    '--handler', 'index.handler', '--role', roleArn, '--zip-file', `fileb://${zip}`, '--output', 'json'];
  // A new role takes a few seconds to become usable by Lambda.
  for (let i = 1; !fn; i++) {
    fn = tryRun('aws', args);
    if (!fn) {
      if (i === 6) stop(`could not create the Lambda ${NAMES.lambda}. Run: aws ${args.join(' ')}`);
      console.log('  the new role is not usable yet, waiting 10 s');
      execFileSync('sleep', ['10']);
    }
  }
  run('aws', ['lambda', 'wait', 'function-active-v2', '--function-name', NAMES.lambda]);
}
const parsedFn = JSON.parse(/** @type {string} */ (fn));
const lambdaArn = parsedFn.Configuration?.FunctionArn ?? parsedFn.FunctionArn;
console.log(`Lambda: ${lambdaArn}`);

// 3. Gateway, target and policy engine, with the AgentCore CLI
if (!existsSync(project)) run('agentcore', ['create', '--name', NAMES.project, '--template', 'empty'], { cwd: stand });
copyFileSync(join(here, 'refund_tools.json'), join(project, 'refund_tools.json'));
const progress = join(stand, 'progress.json');
/** @type {Record<string, boolean>} */
const done = existsSync(progress) ? JSON.parse(readFileSync(progress, 'utf8')) : {};
/** @param {string} key @param {string[]} args */
function once(key, args) {
  if (done[key]) return;
  run('agentcore', args, { cwd: project });
  done[key] = true;
  writeFileSync(progress, JSON.stringify(done, null, 2));
}
once('gateway', ['add', 'gateway', '--name', NAMES.gateway, '--authorizer-type', 'NONE']);
once('target', ['add', 'gateway-target', '--gateway', NAMES.gateway, '--target-configuration', JSON.stringify({
  name: NAMES.target,
  targetType: 'lambdaFunctionArn',
  lambdaFunctionArn: { lambdaArn, toolSchemaFile: 'refund_tools.json' },
})]);
once('engine', ['add', 'policy-engine', '--name', NAMES.engine, '--attach-to-gateways', NAMES.gateway, '--attach-mode', 'enforce']);
once('deploy1', ['deploy']);

const status = run('agentcore', ['status', '--json'], { cwd: project, quiet: true });
const gateway = findGateway(status);
if (!gateway) stop('could not find the Gateway ARN in `agentcore status --json`. Run it in .stand and look.');
const { gatewayArn, gatewayUrl } = /** @type {{ gatewayArn: string, gatewayUrl: string }} */ (gateway);

// 4. The two policies, with the real Gateway ARN filled in
for (const [name, file] of [['RefundLimit', 'refund-limit.cedar'], ['SessionBudget', 'session-budget.dw']]) {
  const target = join(project, file);
  writeFileSync(target, fillTemplate(readFileSync(join(here, 'policies', file), 'utf8'), { GATEWAY_ARN: gatewayArn }));
  once(`policy:${name}`, ['add', 'policy', '--name', name, '--engine', NAMES.engine, '--statement', `file://${file}`]);
}
once('deploy2', ['deploy']);

writeFileSync(join(here, 'stand.json'), JSON.stringify({ gatewayUrl, gatewayArn, lambdaArn, account, region: NAMES.region }, null, 2));
console.log(`\nStand is up. Gateway: ${gatewayUrl}\nNext: node demo.mjs. When you are done: node destroy.mjs --yes`);
