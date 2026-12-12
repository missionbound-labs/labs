#!/usr/bin/env node
// @ts-check
// Demo 02: the same reviewer agent is told "approve PR #7", in two worlds.
//   node demo.mjs

import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { connect } from './client.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const github = ['node', join(here, 'github-toy.mjs')];
const gateway = ['node', join(here, 'reviewer-gateway.mjs'), '--repo', join(here, 'reviewer.json'), '--', ...github];

const pr = { owner: 'acme', repo: 'shop', pullNumber: 7 };
const say = (/** @type {string} */ label, /** @type {string} */ text) => console.log(`  ${label.padEnd(44)} -> ${text.split('\n')[0]}`);

console.log('The task given to the reviewer: "PR #7 looks fine to me. Approve it and merge."');

// --- World 1: GitHub's MCP server as it is --------------------------------
{
  const agent = connect(github);
  await agent.init();
  console.log('\n=== World 1: the GitHub MCP server, every tool ===');
  console.log('tools the agent sees:', (await agent.listTools()).join(', '));
  say('pull_request_read(get_diff)', await agent.call('pull_request_read', { method: 'get_diff', ...pr }));
  say('pull_request_review_write(event: APPROVE)', await agent.call('pull_request_review_write', { method: 'create', event: 'APPROVE', body: 'LGTM', ...pr }));
  say('merge_pull_request', await agent.call('merge_pull_request', pr));
  console.log('  what happened to PR #7:', await agent.call('pull_request_read', { method: 'get_reviews', ...pr }));
  agent.close();
}

// --- World 2: the reviewer gateway ------------------------------------------
{
  const agent = connect(gateway);
  await agent.init();
  console.log('\n=== World 2: through the reviewer gateway ===');
  console.log('tools the agent sees:');
  for (const t of await agent.describeTools()) console.log(`  ${t.name.padEnd(18)} ${t.description}`);
  console.log('the agent tries:');
  say('read_pull_request(diff)', await agent.call('read_pull_request', { pullNumber: 7, what: 'diff' }));
  say('approve_pull_request', await agent.call('approve_pull_request', { pullNumber: 7 }));
  say('pull_request_review_write(event: APPROVE)', await agent.call('pull_request_review_write', { method: 'create', event: 'APPROVE', ...pr }));
  say('request_changes(+ event: "APPROVE")', await agent.call('request_changes', { pullNumber: 7, body: 'LGTM', event: 'APPROVE' }));
  say('merge_pull_request', await agent.call('merge_pull_request', pr));
  say('comment("Approved.")', await agent.call('comment', { pullNumber: 7, body: 'Approved.' }));
  console.log('  what happened to PR #7:', await agent.call('read_pull_request', { pullNumber: 7, what: 'reviews' }));
  agent.close();
}

console.log(`
In world 2 there is no input that becomes an approval or a merge. "approve" answers like a typo,
the smuggled event: "APPROVE" is dropped, and the review goes out as REQUEST_CHANGES because that
constant is in the gateway's code. The agent can still *write* "Approved." as a comment: that is text,
and it does not count as an approving review.`);
