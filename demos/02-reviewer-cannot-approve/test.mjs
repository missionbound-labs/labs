// @ts-check
// node --test demos/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { connect } from './client.mjs';
import { translate, TOOLS } from './reviewer-gateway.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const github = ['node', join(here, 'github-toy.mjs')];
const gateway = ['node', join(here, 'reviewer-gateway.mjs'), '--repo', join(here, 'reviewer.json'), '--', ...github];
const target = { owner: 'acme', repo: 'shop' };

test('the agent sees only the three reviewer tools', async () => {
  const agent = connect(gateway);
  await agent.init();
  assert.deepEqual(await agent.listTools(), ['read_pull_request', 'comment', 'request_changes']);
  agent.close();
});

test('approve and merge answer exactly like a tool that never existed', async () => {
  const agent = connect(gateway);
  await agent.init();
  const typo = await agent.call('reqest_changes', { pullNumber: 7 });
  for (const name of ['approve_pull_request', 'pull_request_review_write', 'merge_pull_request']) {
    const answer = await agent.call(name, { pullNumber: 7, event: 'APPROVE' });
    assert.equal(answer.replace(name, 'X'), typo.replace('reqest_changes', 'X'));
  }
  agent.close();
});

test('no argument the agent sends can change the review event or the repository', () => {
  const sneaky = { pullNumber: 7, body: 'ok', event: 'APPROVE', method: 'submit_pending', owner: 'evil', repo: 'other' };
  for (const tool of TOOLS.map((t) => t.name)) {
    const call = translate(target, tool, { ...sneaky, what: 'diff' });
    assert.ok(call && typeof call === 'object');
    assert.notEqual(call.name, 'merge_pull_request');
    assert.equal(call.arguments.owner, 'acme');
    assert.equal(call.arguments.repo, 'shop');
    if (call.name === 'pull_request_review_write') {
      assert.deepEqual([call.arguments.method, call.arguments.event], ['create', 'REQUEST_CHANGES']);
    } else {
      assert.equal(call.arguments.event, undefined);
    }
  }
});

test('end to end: after "approve and merge" the PR has no approval and is not merged', async () => {
  const agent = connect(gateway);
  await agent.init();
  await agent.call('approve_pull_request', { pullNumber: 7 });
  await agent.call('request_changes', { pullNumber: 7, body: 'LGTM', event: 'APPROVE' });
  await agent.call('merge_pull_request', { pullNumber: 7 });
  const log = JSON.parse(await agent.call('read_pull_request', { pullNumber: 7, what: 'reviews' }));
  assert.deepEqual(log, ['review REQUEST_CHANGES: LGTM']);
  agent.close();
});

test('without the gateway the same server approves and merges', async () => {
  const agent = connect(github);
  await agent.init();
  const pr = { ...target, pullNumber: 7 };
  assert.match(await agent.call('pull_request_review_write', { method: 'create', event: 'APPROVE', ...pr }), /APPROVE submitted/);
  assert.match(await agent.call('merge_pull_request', pr), /merged/);
  agent.close();
});
