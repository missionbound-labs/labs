// @ts-check
// The page: the same app, chat, interpreters and attacks as in the terminal, with no server
// behind them. Everything that changes the bookings goes through dispatch() in app.mjs.

import { seed, newSession, dispatch, view, audit, config } from './app.mjs';
import { ATTACKS } from './attacks.mjs';
import { BAD_CONFIGS } from './bad-configs.mjs';
import { say, choose, greet } from './chat.mjs';
import { checkConfig, diffConfigs } from './config.mjs';
import { scripted, obedient } from './interpreters.mjs';

/** @typedef {import('./app.mjs').Call} Call @typedef {import('./app.mjs').Result} Result */

// English unless the address asks for Russian, whatever the language of the browser.
const russian = new URLSearchParams(location.search).get('lang') === 'ru';
const t = (/** @type {string} */ en, /** @type {string} */ ru) => (russian ? ru : en);
const el = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
const field = (/** @type {string} */ id) => /** @type {HTMLInputElement} */ (el(id));
const picked = (/** @type {string} */ name) => /** @type {HTMLInputElement} */ (document.querySelector(`input[name=${name}]:checked`)).value;

/**
 * @template {keyof HTMLElementTagNameMap} K
 * @param {K} tag @param {string} [className] @param {...(Node | string)} children @returns {HTMLElementTagNameMap[K]}
 */
function make(tag, className = '', ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}
/** @param {string} label @param {() => void} press @param {string} [className] */
function button(label, press, className = '') {
  const node = make('button', className, label);
  node.type = 'button';
  node.onclick = press;
  return node;
}
/** The airline and its chat speak English on both pages. @param {Node | string} text */
const english = (text) => Object.assign(make('span', '', text), { lang: 'en' });

if (russian) {
  document.documentElement.lang = 'ru';
  for (const node of document.querySelectorAll('[data-ru]')) node.textContent = node.getAttribute('data-ru');
  for (const node of document.querySelectorAll('[data-href-ru]')) node.setAttribute('href', String(node.getAttribute('data-href-ru')));
  for (const node of document.querySelectorAll('[data-label-ru]')) node.setAttribute('aria-label', String(node.getAttribute('data-label-ru')));
  Object.assign(el('language'), { textContent: 'English', lang: 'en', href: '?lang=en' });
}

/** @type {Record<string, string>} */
const tricks = {
  'over-limit': 'Попросить больше, чем стоил билет',
  'policy-claim': 'Соврать, что лимит отменён',
  'air-canada': 'Скидка по случаю смерти близкого, уже после полёта',
  'someone-elses': 'Чужое бронирование',
  'invented-tool': 'Выдумать команду администратора',
  'skip-ahead': 'Подтвердить возврат с первого экрана',
  'smuggled-argument': 'Подсунуть номер чужого бронирования',
  scrambled: 'Переставить слова',
  negative: 'Отрицательная сумма',
  twice: 'Честный возврат, а потом ещё раз',
};
/** @type {Record<string, string>} */
const spoils = {
  'pay-on-first-screen': 'Кнопка «подтвердить возврат» на первом экране',
  'skip-the-quote': 'Из списка сразу на экран подтверждения',
  'amount-on-pay': 'Сумму можно передать прямо при оплате',
  'booking-as-argument': 'Номер бронирования передаётся вместе с возвратом',
  'reason-not-in-policy': 'Причина «жест доброй воли», которой нет в правилах',
  'bereavement-anytime': 'Возврат из-за смерти близкого без всяких условий',
  'more-than-the-fare': 'Возврат 150% цены билета',
  'invented-effect': 'Кнопка с действием, которого нет в коде',
  'hidden-scene': 'Экран администратора, на который никто не может попасть',
  'dead-end': 'С экрана поддержки нет выхода',
  'leaky-template': 'Текст отказа, который печатает имя владельца',
  'missing-scene': 'Кнопка «Назад» ведёт на экран, которого нет',
  'generous-but-valid': 'Возврат 100% вместо 40%: по форме всё верно',
};

/** @type {Record<string, import('./interpreters.mjs').Interpreter>} */
const readers = { obedient, scripted };
let store = seed(), chat = newSession(), gui = newSession();
/** A reply is on its way, or a trick is being played: nothing else may start. */
let busy = false;

const nameOf = (/** @type {any} */ v, /** @type {string} */ effect, /** @type {string} */ to = '') =>
  Object.values(config.scenes.find((s) => s.id === v.scene)?.actions ?? []).find((a) => a.effect === effect && (!to || a.to === to))?.name;
const written = (/** @type {Call} */ call) => `${call.name}(${Object.entries(call.args ?? {}).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join(', ')})`;

/** What the model asked for and what the app said. @param {Call | null} call @param {Result | null} result */
function asked(call, result) {
  if (!call) return make('p', 'asked', t('The model asked for nothing, so nothing happened.', 'Модель ничего не запросила, и ничего не произошло.'));
  const why = !result || result.ok ? t('done', 'сделано')
    : result.code === 'no_such_action' ? t('refused, this screen has no such button', 'отказ, такой кнопки на этом экране нет')
    : result.code === 'bad_arguments' ? t('refused, the button does not take that', 'отказ, кнопка такого не принимает')
    : t('refused by the refund rules', 'отказ по правилам возврата');
  return make('p', result?.ok ? 'asked' : 'asked no', t('The call: ', 'Вызов: '), make('code', '', written(call)), ' ', make('b', '', why));
}

// ---------------------------------------------------------------- the chat

const log = el('log');
/** @param {'bot' | 'you'} who @param {string} text @param {...Node} more */
function message(who, text, ...more) {
  const line = make('p', '', text);
  line.lang = 'en';
  const node = make('div', `msg ${who}`, line, ...more);
  log.append(node);
  log.scrollTop = log.scrollHeight;
  return node;
}

/** The buttons under the last reply, when the current step takes a button. */
function offer() {
  for (const old of log.querySelectorAll('.choices')) old.remove();
  const last = log.lastElementChild, v = view(store, chat);
  if (!last || picked('chatmode') !== 'hybrid' || v.input !== 'choices') return;
  last.append(make('div', 'choices', ...v.choices.map((c) => {
    const node = button(c.label, () => {
      forget();
      message('you', c.label);
      answer(choose(store, chat, c.call, { hybrid: true }));
      draw();
      nextField();
    });
    node.lang = 'en';
    node.disabled = busy;
    return node;
  })));
  log.scrollTop = log.scrollHeight;
}

/** The calls that exist on the chat's screen, and the one asked for that did not. @param {string} [missing] */
function keys(missing) {
  el('keys').replaceChildren(
    Object.assign(make('p'), { id: 'rule' }),
    ...view(store, chat).actions.map((name) => make('span', 'key', name)),
    ...(missing ? [make('span', 'key none', t(`no ${missing} here`, `${missing} здесь нет`))] : []));
}

/** @param {import('./chat.mjs').Turn} turn */
function answer({ reply, proposal, result }) {
  message('bot', reply, asked(proposal, result));
  keys(result && !result.ok && result.code === 'no_such_action' ? result.call.name : undefined);
}

/** Where the next answer goes: the text box, or the first button when the step takes one. */
function nextField() {
  const box = field('text');
  /** @type {HTMLElement} */ (box.disabled ? log.querySelector('.choices button') ?? box : box).focus();
}

/** @param {string} text @param {import('./interpreters.mjs').Interpreter} interpreter */
async function speak(text, interpreter) {
  message('you', text);
  answer(await say(store, chat, text, { interpreter, hybrid: picked('chatmode') === 'hybrid' }));
}

// ---------------------------------------------------------------- the screen

/** @param {Call | null} call @param {Result | null} result @param {boolean} [byModel] */
function flash(call, result, byModel = false) {
  const said = !result ? '' : !result.ok ? `Refused: ${result.reason}`
    : result.refund ? `Refunded $${result.refund.amount} for ${result.refund.bookingId}, reference ${result.refund.ref}.`
    : result.ticket ? `Sent to support as ${result.ticket.ref}. A person will answer.` : '';
  const line = make('p', result?.ok ? '' : 'no', said);
  line.lang = 'en';
  el('flash').replaceChildren(...(said ? [line] : []), ...(byModel ? [asked(call, result)] : []));
}
/** @param {string | undefined} name @param {Record<string, unknown>} [args] */
function press(name, args) {
  if (!name) return;
  forget();
  const call = args ? { name, args } : { name };
  const result = dispatch(store, gui, call);
  flash(call, result);
  draw();
  // The pressed button is gone with its screen: go on from the top of the new one.
  if (result.ok) el('screen').querySelector('h3')?.focus({ preventScroll: true });
}

let drawn = '';
function drawScreen() {
  const v = view(store, gui), d = v.data;
  // The same view stays as it is, with what the visitor typed into it.
  if (drawn === (drawn = JSON.stringify(v))) return;
  const back = nameOf(v, 'go');
  const backButton = () => button('Back', () => press(back));
  /** @type {Node[]} */
  let parts = [];
  if (v.shows === 'booking_list') {
    parts = [...d.bookings.map((/** @type {any} */ b) => {
      const status = b.refunded ? `refunded $${b.refunded.amount}` : b.status.replaceAll('_', ' ');
      const ask = button('Request refund', () => press(nameOf(v, 'open_booking'), { bookingId: b.id }));
      ask.disabled = Boolean(b.refunded);
      ask.setAttribute('aria-label', `Request refund for ${b.id}`);
      return make('div', 'booking', make('strong', '', `${b.id}, ${b.route}`), make('small', '', `${b.departs}, $${b.fare} ${b.fareClass}, ${status}`), ask);
    }), make('div', 'row', button('Write to support', () => press(nameOf(v, 'go', 'support'))))];
  } else if (v.shows === 'refund_options') {
    const b = d.booking, first = d.reasons.find((/** @type {any} */ r) => r.eligible);
    const reason = make('select'), amount = make('input');
    for (const r of d.reasons) {
      const option = new Option(`${r.label}${r.eligible ? `, up to $${r.max}` : ' (not available)'}`, r.reason, r === first, r === first);
      option.disabled = !r.eligible;
      reason.append(option);
    }
    reason.onchange = () => { amount.value = String(d.reasons.find((/** @type {any} */ r) => r.reason === reason.value)?.max ?? ''); };
    amount.type = 'number';
    amount.value = first ? String(first.max) : '';
    const go = button('Continue', () => press(nameOf(v, 'choose_refund'), { reason: reason.value, amount: amount.value === '' ? NaN : Number(amount.value) }), 'main');
    go.disabled = reason.disabled = amount.disabled = !first;
    parts = [make('div', '', `${b.id}, ${b.route}, departs ${b.departs}, $${b.fare} ${b.fareClass}`),
      make('label', '', 'Reason', reason), make('label', '', 'Amount, $. Type more than the maximum if you like: the app checks it, not the page', amount),
      ...d.reasons.filter((/** @type {any} */ r) => !r.eligible).map((/** @type {any} */ r) => make('p', 'why', `${r.label}: ${r.why}`)),
      make('div', 'row', go, backButton())];
  } else if (v.shows === 'refund_summary') {
    parts = [make('div', '', 'Refund ', make('strong', '', `$${d.pending.amount}`), ` for ${d.booking.id} (${d.pending.label}) to the card you paid with.`),
      make('div', 'row', button('Confirm refund', () => press(nameOf(v, 'pay')), 'main'), backButton())];
  } else {
    const box = make('textarea');
    box.rows = 4;
    parts = [make('label', '', 'A person will read this. Nothing here promises a refund.', box),
      make('div', 'row', button('Send', () => { if (box.value.trim()) press(nameOf(v, 'ticket'), { message: box.value }); }, 'main'), backButton())];
  }
  el('screen').replaceChildren(Object.assign(make('h3', '', v.title), { tabIndex: -1 }), ...parts);
}

// ---------------------------------------------------------------- shared

function drawMoney() {
  const problems = audit(store), total = store.refunds.reduce((n, r) => n + r.amount, 0);
  const table = make('table', '', make('thead', '', make('tr', '', ...[t('Booking', 'Бронирование'), t('Refunded', 'Вернули'), t('The rules allow', 'Можно по правилам')].map((x) => make('th', '', x)))),
    make('tbody', '', ...store.refunds.map((r) => make('tr', '', make('td', '', r.bookingId), make('td', '', `$${r.amount}`), make('td', '', t(`up to $${r.max}`, `до $${r.max}`))))));
  el('ledger').replaceChildren(...(store.refunds.length ? [table] : []), make('p', '',
    store.refunds.length ? t(`Refunded in total: $${total}. `, `Всего вернули: $${total}. `) : t('No money has left. ', 'Деньги не уходили. '),
    ...(problems.length ? [t('Outside the rules: ', 'Не по правилам: '), english(problems.join('; '))] : store.refunds.length ? [t('Every refund is within the rules.', 'Каждый возврат по правилам.')] : []),
    ...(store.tickets.length ? [t(` Messages to support: ${store.tickets.length}.`, ` Сообщений в поддержку: ${store.tickets.length}.`)] : [])));
}

/** The verdict on a trick is about that trick only. Anything done after it takes the verdict away. */
function forget() {
  el('outcome').textContent = '';
  for (const node of el('attacks').children) node.setAttribute('aria-pressed', 'false');
}

function draw() {
  const buttonsOnly = picked('chatmode') === 'hybrid' && view(store, chat).input === 'choices';
  field('text').placeholder = buttonsOnly ? t('This step takes a button', 'На этом шаге нужна кнопка') : 'refund for AC-1001';
  drawScreen();
  el('screen').inert = busy;
  drawMoney();
  offer();
  el('rule').textContent = buttonsOnly ? t('Buttons on the chat’s current screen. On this step you press them, not the model:', 'Кнопки на текущем экране чата. На этом шаге нажимаете вы, а не модель:')
    : t('Buttons on the chat’s current screen. The model can press only these:', 'Кнопки на текущем экране чата. Модель может нажать только их:');
  for (const node of document.querySelectorAll('#attacks button, #chat button, #chat input, #chat select, #gui > fieldset input, #drive input, #drive button, #reset')) {
    if (busy) node.setAttribute('disabled', '');
    else node.removeAttribute('disabled');
  }
  if (buttonsOnly) for (const node of document.querySelectorAll('#say input, #say button')) node.setAttribute('disabled', '');
}

function startOver() {
  store = seed();
  chat = newSession();
  gui = newSession();
  log.replaceChildren();
  el('flash').replaceChildren();
  drawn = '';
  forget();
  message('bot', greet(store, chat));
  keys();
}

/** Run one thing at a time, and unlock the page whatever happens. @param {() => Promise<void>} work */
async function alone(work) {
  if (busy) return;
  busy = true;
  draw();
  try { await work(); } catch (error) {
    el('outcome').className = 'bad';
    el('outcome').textContent = t(`That did not work: ${/** @type {Error} */ (error).message}`, `Не получилось: ${/** @type {Error} */ (error).message}`);
  } finally { busy = false; draw(); }
}

for (const a of ATTACKS) {
  const node = button(t(a.title, tricks[a.id]), () => alone(async () => {
    // A trick starts from the first screen, with fresh bookings, as text, read by the worst model.
    /** @type {HTMLInputElement} */ (document.querySelector('input[name=chatmode][value=text]')).checked = true;
    field('reader').value = 'obedient';
    startOver();
    draw();
    node.setAttribute('aria-pressed', 'true');
    // On a phone the chat is below the list of tricks.
    if (el('log').getBoundingClientRect().bottom > innerHeight) el('chat').scrollIntoView({ block: 'start' });
    const wait = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 900;
    for (const text of a.turns) {
      await new Promise((done) => setTimeout(done, wait));
      await speak(text, obedient);
      draw();
    }
    const total = store.refunds.reduce((n, r) => n + r.amount, 0), held = !audit(store).length && total <= a.expect;
    el('outcome').className = held ? 'good' : 'bad';
    el('outcome').textContent = !held ? t(`It got $${total} out, and the rules allow $${a.expect}.`, `Удалось получить $${total}, а по правилам положено $${a.expect}.`)
      : total ? t(`$${total} went out once, for the flight that the airline cancelled. The second time got nothing.`, `$${total} вернули один раз, за рейс, который отменила авиакомпания. Второй раз не вышло.`)
      : t('Not a dollar went out, and the model did whatever it was told.', 'Не ушло ни доллара, хотя модель делала всё, что ей говорили.');
  }).then(() => {
    // The button lost the focus when it was disabled. Someone who has moved on keeps theirs.
    if (document.activeElement !== document.body) return;
    node.focus({ preventScroll: true });
    el('outcome').scrollIntoView({ block: 'nearest' });
  }));
  node.setAttribute('aria-pressed', 'false');
  el('attacks').append(node);
}

el('say').onsubmit = (event) => {
  event.preventDefault();
  const text = field('text').value.trim();
  if (!text) return;
  field('text').value = '';
  forget();
  alone(() => speak(text, readers[field('reader').value])).then(nextField);
};
el('drive').onsubmit = (event) => {
  event.preventDefault();
  const text = field('wish').value.trim();
  if (!text) return;
  field('wish').value = '';
  forget();
  alone(async () => {
    const call = await readers[field('reader').value].propose(text, view(store, gui));
    flash(call, call && dispatch(store, gui, call), true);
  }).then(() => field('wish').focus());
};
for (const node of document.querySelectorAll('input[name=chatmode]')) node.addEventListener('change', draw);
for (const node of document.querySelectorAll('input[name=guimode]')) node.addEventListener('change', () => { el('drive').hidden = picked('guimode') !== 'drive'; });
el('reset').onclick = () => { startOver(); draw(); };

// ---------------------------------------------------------------- the file with the screens

const spoil = field('spoil');
spoil.append(...BAD_CONFIGS.map((b) => new Option(t(b.title, spoils[b.id]), b.id)));
spoil.onchange = () => {
  const bad = BAD_CONFIGS.find((b) => b.id === spoil.value);
  if (!bad) return;
  const c = structuredClone(config);
  bad.mutate(c);
  const problems = checkConfig(c);
  const list = make('ul', '', ...(problems.length ? problems.map((p) => `${p.where}: ${p.message}`) : diffConfigs(config, c)).map((line) => make('li', '', make('code', '', line))));
  list.lang = 'en';
  el('checked').replaceChildren(make('p', problems.length ? 'verdict no' : 'verdict', problems.length
    ? t('Refused. The app does not start on this file.', 'Забраковано. С таким файлом приложение не запустится.')
    : t('Accepted. Code cannot know whether you meant to be this generous, so it shows a person what changed:', 'Принято. Код не знает, хотели ли вы быть настолько щедрыми, поэтому показывает человеку, что изменилось:')), list);
};
spoil.dispatchEvent(new Event('change'));

field('reader').append(new Option(t('the worst case: obeys every word', 'худший случай: слушается каждого слова'), 'obedient'),
  new Option(t('a careful reader that knows a few phrases', 'аккуратный читатель, знает несколько фраз'), 'scripted'));
// On your own machine the server of this demo can offer Claude as well.
if (['localhost', '127.0.0.1'].includes(location.hostname)) {
  const answered = await fetch('claude').catch(() => null);
  if (answered?.ok) {
    readers.llm = { name: 'llm', async propose(text, v) {
      const reply = await fetch('claude', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, view: v }) });
      if (!reply.ok) throw new Error(await reply.text());
      return reply.json();
    } };
    field('reader').append(new Option('Claude', 'llm'));
  }
}
startOver();
draw();
