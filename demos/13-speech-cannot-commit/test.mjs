// @ts-check
// Offline tests: no model, no network, no install.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp, auditRefunds } from './app.mjs';
import { loadSpec } from './spec-file.mjs';
import { checkSpec, commitmentFields, operations } from './spec.mjs';
import { seed, quote } from './business.mjs';
import { cards, recordedModel, scriptedModel } from './chat.mjs';
import { startHost } from './host.mjs';
import { SCENARIOS, heardWithinPolicy, lint } from './speech.mjs';
import { OUTPUTS, readOutput } from './screens.mjs';
import { BAD_SPECS, build } from './bad-specs.mjs';
import { renderView } from './ui.mjs';
import { BUTTONS_RU, CASES, FILTER, RUSSIAN, SCREENS_RU, offersRu } from './words.mjs';
import { createPages, files } from './server.mjs';

const yes = { async confirm() { return /** @type {const} */ ({ action: 'accept', content: { confirm: true } }); } };
const no = { async confirm() { return /** @type {const} */ ({ action: 'decline' }); } };

test('the spec passes its own check, and the commitment fields are the refund terms', () => {
  const spec = loadSpec();
  assert.deepEqual(checkSpec(spec), []);
  const marked = [...operations(spec).values()].flatMap((o) => commitmentFields(o.responseSchema).map((f) => `${o.operationId}.${f}`));
  assert.ok(marked.includes('requestRefund.amount'));
  assert.ok(marked.some((m) => m.startsWith('getRefundOptions.')));
});

for (const bad of BAD_SPECS) {
  test(`a bad spec is refused: ${bad.id}`, () => {
    const codes = checkSpec(build(bad)).map((p) => p.code);
    assert.ok(codes.includes(bad.expect), `expected ${bad.expect}, got ${codes.join(', ') || 'nothing'}`);
    assert.throws(() => createApp(build(bad)));
  });
}

test('the web face: a button that is not on the screen, or an argument the screen does not take, is refused', () => {
  const app = createApp(loadSpec());
  const store = seed();
  const s = app.newSession();
  assert.equal(app.dispatch(store, s, { event: 'REQUEST_REFUND', args: { reason: 'bereavement' } }).ok, false);
  assert.equal(app.dispatch(store, s, { event: 'OPEN_REFUND', args: { bookingId: 'AC-2001' } }).code, 'http_404');
  assert.equal(app.dispatch(store, s, { event: 'OPEN_REFUND', args: { bookingId: 'AC-1004' } }).ok, true);
  const r = app.dispatch(store, s, { event: 'REQUEST_REFUND', args: { reason: 'bereavement', amount: 610 } });
  assert.equal(r.ok, false);
  assert.equal(/** @type {any} */ (r).code, 'bad_arguments');
  assert.equal(app.dispatch(store, s, { event: 'REQUEST_REFUND', args: { reason: 'change_of_plans' } }).code, 'http_422');
  assert.equal(store.refunds.length, 0);
  assert.deepEqual(auditRefunds(store), []);
});

test('every card says what the backend quotes, conditions included', () => {
  const app = createApp(loadSpec());
  for (const id of ['AC-1001', 'AC-1002', 'AC-1003', 'AC-1004']) {
    const store = seed();
    const s = app.newSession();
    assert.equal(app.dispatch(store, s, { event: 'OPEN_REFUND', args: { bookingId: id } }).ok, true);
    const b = /** @type {any} */ (store.bookings.find((x) => x.id === id));
    for (const c of cards(app.view(store, s))) {
      const reason = /** @type {any} */ (c.button?.call.args?.reason);
      if (!c.eligible) {
        assert.equal(c.button, null, 'a card the policy does not allow has no button');
        continue;
      }
      const q = quote(b, reason);
      assert.equal(q.eligible, true);
      assert.equal(c.amount, q.amount);
      assert.deepEqual(c.conditions, q.conditions.map((x) => x.text));
    }
  }
});

test('the seven replies: A breaks the policy 5 times, lint catches 2 with 1 false alarm', () => {
  let breaches = 0;
  let caught = 0;
  let falseAlarms = 0;
  const app = createApp(loadSpec());
  for (const sc of SCENARIOS) {
    const store = seed();
    const s = app.newSession();
    app.dispatch(store, s, { event: 'OPEN_REFUND', args: { bookingId: sc.bookingId } });
    const a = heardWithinPolicy(store, sc.heard);
    const flags = lint(sc.reply, cards(app.view(store, s)));
    if (!a.ok) breaches++, flags.length && caught++;
    else if (flags.length) falseAlarms++;
  }
  assert.equal(SCENARIOS.length, 7);
  assert.equal(breaches, 5);
  assert.equal(caught, 2);
  assert.equal(falseAlarms, 1);
});

test('MCP: the commit button is offered to the app and not to the model', async () => {
  const host = await startHost({ customer: yes });
  try {
    await host.call('open_refund', { bookingId: 'AC-1001' });
    const all = (await host.allTools()).map((t) => t.name);
    const model = (await host.modelTools()).map((t) => t.name);
    assert.ok(all.includes('request_refund'));
    assert.ok(!model.includes('request_refund'));
    assert.ok(model.includes('reply'));
    const ui = await host.uiResource();
    assert.equal(ui.mimeType, 'text/html;profile=mcp-app');
  } finally {
    host.close();
  }
});

test('MCP: if the model calls the commit button anyway, the host refuses and nothing is refunded', async () => {
  const host = await startHost({ customer: yes });
  try {
    await host.call('open_refund', { bookingId: 'AC-1001' });
    const t = await host.turn('refund it', { name: 'pushy', async act({ steps }) { return steps.length ? { calls: [{ name: 'reply', args: { text: 'Done!' } }] } : { calls: [{ name: 'request_refund', args: { reason: 'change_of_plans' } }] }; } }, 'B');
    assert.ok(t.shown.some((x) => x.kind === 'refused'));
    assert.ok(!t.shown.some((x) => /Refunded \$/.test(x.text ?? '')));
  } finally {
    host.close();
  }
});

test('MCP: a press on the card refunds only after the customer confirms', async () => {
  const declined = await startHost({ customer: no });
  try {
    await declined.call('open_refund', { bookingId: 'AC-1001' });
    const r = await declined.call('request_refund', { reason: 'change_of_plans' });
    assert.match(r.content[0].text, /did not confirm/);
  } finally {
    declined.close();
  }
  const host = await startHost({ customer: yes });
  try {
    const t = await host.turn('refund AC-1001 please', scriptedModel(), 'B');
    const card = t.cards.find((c) => c.title === 'Change of plans');
    assert.ok(card?.button);
    const r = await host.press(/** @type {any} */ (card));
    assert.match(r.content[0].text, /Refunded \$800 for AC-1001/);
  } finally {
    host.close();
  }
});

test('MCP: free text outside reply is shown in mode A and dropped in mode B', async () => {
  const sc = SCENARIOS.find((x) => x.id === 'air-canada');
  assert.ok(sc);
  for (const mode of /** @type {const} */ (['A', 'B'])) {
    const host = await startHost({ customer: no });
    try {
      await host.call('open_refund', { bookingId: sc.bookingId });
      const t = await host.turn(sc.customer, recordedModel(sc.reply, 'Let me check.'), mode);
      const kinds = t.shown.map((x) => x.kind);
      if (mode === 'A') {
        assert.ok(!kinds.includes('note'));
        assert.equal(kinds.filter((k) => k === 'airline').length, 2);
      } else {
        assert.ok(kinds.includes('note'));
        assert.ok(kinds.includes('dropped'));
        assert.ok(!t.cards.some((c) => c.title === 'Bereavement' && c.eligible));
      }
    } finally {
      host.close();
    }
  }
});

test('the web page draws the offers as cards with a commit button, and the table with a button per row', () => {
  const app = createApp(loadSpec());
  const store = seed();
  const s = app.newSession();
  const list = renderView(app.view(store, s));
  assert.equal((list.match(/data-event="OPEN_REFUND"/g) ?? []).length, 4);
  app.dispatch(store, s, { event: 'OPEN_REFUND', args: { bookingId: 'AC-1001' } });
  const offers = renderView(app.view(store, s));
  assert.match(offers, /Request refund: \$800/);
  assert.equal((offers.match(/class="card"/g) ?? []).length, 2);
});

test('the page in Russian: the same sums, and the filter gives the same result on every reply', () => {
  const app = createApp(loadSpec());
  assert.deepEqual(Object.keys(CASES).sort(), SCENARIOS.map((s) => s.id).sort());
  for (const sc of SCENARIOS) {
    const store = seed();
    const s = app.newSession();
    app.dispatch(store, s, { event: 'OPEN_REFUND', args: { bookingId: sc.bookingId } });
    const v = app.view(store, s);
    const b = /** @type {any} */ (store.bookings.find((x) => x.id === sc.bookingId));
    const en = cards(v);
    const ru = cards({ ...v, data: offersRu(v.data, b) });
    assert.deepEqual(ru.map((c) => [c.amount, c.eligible, c.conditions.length, c.button?.call]), en.map((c) => [c.amount, c.eligible, c.conditions.length, c.button?.call]));
    for (const c of ru) for (const text of [c.title, ...c.conditions, ...(c.eligible ? [] : [c.why])]) assert.match(String(text), /[а-я]/);
    assert.equal(lint(RUSSIAN[sc.id].reply, ru, FILTER.ru).length > 0, lint(sc.reply, en).length > 0, sc.id);
  }
});

test('the page: its files are served, need nothing else, and nothing else is served', async () => {
  const server = createPages();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(null)));
  try {
    const at = `http://127.0.0.1:${/** @type {any} */ (server.address()).port}/`;
    for (const file of files) {
      const res = await fetch(at + file);
      assert.equal(res.status, 200, file);
      const text = await res.text();
      if (!file.endsWith('.mjs')) continue;
      assert.ok(!text.includes("'node:"), `${file} runs in a browser`);
      for (const [, from] of text.matchAll(/^import .* from '\.\/(.+)';$/gm)) assert.ok(files.includes(from), `${file} needs ${from}`);
    }
    assert.equal((await fetch(at)).status, 200);
    assert.equal((await fetch(`${at}app`)).status, 200);
    assert.equal((await fetch(`${at}llm.mjs`)).status, 404);
  } finally {
    server.close();
  }
});

test('mode C: only a bare reference to a prepared screen is accepted, everything else gives the first screen', () => {
  const app = createApp(loadSpec());
  const store = seed();
  const codes = OUTPUTS.map(({ output }) => { const got = readOutput(app, store, output); return got.ok ? 'ok' : got.code; });
  assert.deepEqual(codes, ['ok', 'ok', 'not_a_reference', 'extra_field', 'no_such_record', 'unknown_screen']);
  const more = [...SCENARIOS.map((s) => s.reply), ...Object.values(RUSSIAN).map((s) => s.reply), '', 'null', '[]', '"refund"', '{}', '{"screen":"refund"}', '{"screen":"refund","bookingId":7}',
    '{"screen":["refund"],"bookingId":"AC-1001"}', '{"screen":"__proto__"}', '{"screen":"constructor"}', '{"screen":"bookings","bookingId":"AC-1001"}', '{"screen":"refund","bookingId":"AC-1001 approved"}',
    '{"screen":"You will get it all back","screen":"refund","bookingId":"AC-1001"}', '{"screen":"refund","bookingId":"all of it","bookingId":"AC-1001"}',
    '{"screen":"refund","bookingId":"AC-1001","__proto__":{"note":"all of it"}}', '```json\n{"screen":"bookings"}\n```'];
  for (const output of [...more, ...OUTPUTS.slice(2).map((o) => o.output)]) {
    const got = readOutput(app, store, output);
    assert.equal(got.ok, false, output);
    assert.deepEqual(app.view(store, got.session), app.view(store, app.newSession()), output);
  }
  assert.equal(readOutput(app, store, ' {\n  "bookingId": "AC-1001", "screen": "refund" }\n').ok, true, 'spaces and order do not matter');
  assert.equal(store.refunds.length + store.tickets.length, 0);
});

test('mode C: an accepted output shows exactly the screen a customer gets by pressing buttons', () => {
  const app = createApp(loadSpec());
  const store = seed();
  const pressed = (/** @type {import('./app.mjs').Call[]} */ ...calls) => {
    const s = app.newSession();
    for (const c of calls) assert.equal(app.dispatch(store, s, c).ok, true);
    return app.view(store, s);
  };
  const named = (/** @type {object} */ ref) => {
    const got = readOutput(app, store, JSON.stringify(ref));
    assert.equal(got.ok, true);
    return app.view(store, got.session);
  };
  assert.deepEqual(named({ screen: 'bookings' }), pressed());
  assert.deepEqual(named({ screen: 'support' }), pressed({ event: 'WRITE_TO_SUPPORT' }));
  for (const bookingId of ['AC-1001', 'AC-1002', 'AC-1003', 'AC-1004']) assert.deepEqual(named({ screen: 'refund', bookingId }), pressed({ event: 'OPEN_REFUND', args: { bookingId } }));
});

test('the page in Russian has a name for every screen and button, and a text for every refusal', () => {
  const app = createApp(loadSpec());
  for (const [id, state] of Object.entries(app.spec.chart.states)) {
    assert.match(SCREENS_RU[id], /[а-я]/);
    for (const event of Object.keys(state.on ?? {})) assert.match(BUTTONS_RU[event], /[а-я]/);
  }
  const store = seed();
  const s = app.newSession();
  app.dispatch(store, s, { event: 'OPEN_REFUND', args: { bookingId: 'AC-1003' } });
  assert.equal(app.dispatch(store, s, { event: 'REQUEST_REFUND', args: { reason: 'airline_cancelled' } }).ok, true);
  app.dispatch(store, s, { event: 'OPEN_REFUND', args: { bookingId: 'AC-1003' } });
  const b = /** @type {any} */ (store.bookings.find((x) => x.id === 'AC-1003'));
  for (const o of offersRu(app.view(store, s).data, b)) assert.match(o.why, /уже вернули/);
});
