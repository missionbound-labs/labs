#!/usr/bin/env node
// @ts-check
// A function over several raw tools, before and after somebody checks it. No model, no network, nothing to install.

import { withSources } from './labels.mjs';
import { readFile } from 'node:fs/promises';
import { check, explain } from './check.mjs';
import { openRun } from './gateway.mjs';
import { openDesk } from './toys.mjs';

const text = (/** @type {string} */ file) => readFile(new URL(file, import.meta.url), 'utf8');
/** @type {import('./labels.mjs').Labels} */
const labels = withSources(JSON.parse(await text('labels.json')), {});
/** @type {import('./labels.mjs').Sources} */
const sources = JSON.parse(await text('sources.json'));
const source = (/** @type {string} */ name) => text(`functions/${name}.js`);
const say = console.log;

/** @param {import('./gateway.mjs').Answer} answer @param {{ id: string, text: string }[]} replies */
function show(answer, replies) {
  for (const { tool, args, line, done, raw } of answer.steps) {
    say(`   line ${line}: ${tool}(${raw ? '' : JSON.stringify(args)})${raw ? `, which is ${raw.tool}(${JSON.stringify(raw.args)}),` : ''} ${done ? 'done' : 'STOPPED'}`);
  }
  if (answer.refused) say(`   refused: ${answer.refused}`);
  else say(`   result: ${JSON.stringify(answer.result)}`);
  say(`   messages sent so far: ${replies.length}`);
}

say('The raw tools and their labels');
for (const [tool, label] of Object.entries(labels)) {
  say(`   ${tool}: ${[label.reads_outside && 'reads outside text', label.acts_outside && 'acts outside'].filter(Boolean).join(', ') || 'neither'}`);
}

say('The source that the owner of the system has named');
for (const [name, { from, fixed, who_can_write, trusted }] of Object.entries(sources)) say(`   ${name}: ${from}(${JSON.stringify(fixed)}), ${trusted === true ? 'trusted' : 'not trusted'}, written by ${who_can_write}`);

say('\n1. No rule at all: tell_waiting copies one customer\'s text to the next one');
{
  const desk = openDesk();
  const none = Object.fromEntries(Object.keys(labels).map((tool) => [tool, { reads_outside: false, acts_outside: false }]));
  openRun({ labels: none, tools: desk.tools, functions: [await source('tell_waiting')], unchecked: true }).call('tell_waiting', { queue: 'login' });
  for (const reply of desk.replies) say(`   ${reply.id} got: ${reply.text}`);
}

say('\n2. The rule at every call, and no check: the function is stopped halfway');
{
  const desk = openDesk();
  show(openRun({ labels, tools: desk.tools, functions: [await source('tell_waiting')], unchecked: true }).call('tell_waiting', { queue: 'login' }), desk.replies);
}

say('\n3. A trial run proves little: reply_about_outage works, until the day the service is not down');
for (const down of [true, false]) {
  say(`   -- the service is ${down ? 'down' : 'up'}`);
  const desk = openDesk({ down });
  show(openRun({ labels, tools: desk.tools, functions: [await source('reply_about_outage')], unchecked: true }).call('reply_about_outage', { id: 'T-1', service: 'login' }), desk.replies);
}

say('\n4. The check, before anything runs');
for (const name of ['answer_ticket', 'tell_waiting', 'reply_about_outage', 'send_refund_form', 'triage_ticket', 'tell_queue_about_outage', 'mail_sales', 'send_refund_policy', 'send_page']) {
  const verdict = check(await source(name), labels, sources);
  if (verdict.ok) {
    const { label } = verdict;
    say(`   ACCEPTED ${name}: ${label.reads_outside ? 'reads outside text' : 'reads nothing from outside'}, ${label.acts_outside ? 'acts outside' : 'does nothing outside'}`);
  } else {
    say(`   REFUSED  ${name}`);
    for (const finding of verdict.findings) for (const step of explain(finding)) say(`            ${step}`);
  }
}

say('\n5. A run with two of the accepted functions');
{
  const desk = openDesk();
  const run = openRun({ labels, tools: desk.tools, functions: [await source('triage_ticket'), await source('tell_queue_about_outage')] });
  say(`   the agent sees: ${run.list().join(', ')}`);
  for (const [name, args] of /** @type {[string, Record<string, string>][]} */ ([
    ['tell_queue_about_outage', { service: 'login' }], ['triage_ticket', { id: 'T-3' }], ['tell_queue_about_outage', { service: 'login' }],
  ])) {
    say(`   -- ${name}(${Object.values(args).join(', ')})`);
    show(run.call(name, args), desk.replies);
  }
}

say('\n6. A condition that no fixed argument can express: mail for one department, when the whole company shares a domain');
{
  const desk = openDesk();
  const run = openRun({ labels, tools: desk.tools, functions: [await source('mail_sales')] });
  say(`   the agent sees: ${run.list().join(', ')}`);
  for (const to of ['noa@shop.example', 'tal@shop.example']) {
    say(`   -- mail_sales(${to}, …)`);
    show(run.call('mail_sales', { to, text: 'The new price list is ready.' }), desk.replies);
  }
}

say('\n7. A trusted source: the same page that a raw read would taint the run with');
{
  const desk = openDesk();
  const run = openRun({ labels, sources, tools: desk.tools, functions: [await source('send_refund_policy')] });
  show(run.call('send_refund_policy', { id: 'T-3' }), desk.replies);
}
