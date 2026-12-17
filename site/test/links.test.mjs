// @ts-check
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { demoIdFromPath, siteHref } from '../src/lib/links.mjs';

const R = 'https://github.com/missionbound-labs/labs';

test('a file next to the README goes to GitHub', () => {
	assert.equal(siteHref('users.json', '03-mandate-gate'), `${R}/blob/main/demos/03-mandate-gate/users.json`);
	assert.equal(siteHref('policies/a.cedar', '04-temporal-gate'), `${R}/blob/main/demos/04-temporal-gate/policies/a.cedar`);
});

test('a folder goes to its tree on GitHub', () => {
	assert.equal(siteHref('policies/', '03-mandate-gate'), `${R}/tree/main/demos/03-mandate-gate/policies/`);
});

test('another demo goes to its page on the site', () => {
	assert.equal(siteHref('../05-policy-blindspots/', '04-temporal-gate'), '/demos/05-policy-blindspots/');
});

test('the agent prompt goes to its page on the site', () => {
	assert.equal(siteHref('AGENT-PROMPT.md', '04-temporal-gate'), '/demos/04-temporal-gate/prompt/');
	assert.equal(siteHref('AGENT-PROMPT.md#steps', '04-temporal-gate'), '/demos/04-temporal-gate/prompt/#steps');
});

test('absolute links and anchors stay as they are', () => {
	for (const h of ['https://www.npmjs.com/package/x', '#run-it', 'mailto:a@b.c', '/x/']) {
		assert.equal(siteHref(h, '01-absent-tool'), h);
	}
});

test('a link above the demos folder goes to GitHub', () => {
	assert.equal(siteHref('../../README.md', '01-absent-tool'), `${R}/blob/main/README.md`);
});

test('the demo id comes from the file path', () => {
	assert.equal(demoIdFromPath('/x/labs/demos/03-mandate-gate/README.md'), '03-mandate-gate');
	assert.equal(demoIdFromPath('C:\\labs\\demos\\01-absent-tool\\AGENT-PROMPT.md'), '01-absent-tool');
	assert.equal(demoIdFromPath('/x/README.md'), undefined);
});
