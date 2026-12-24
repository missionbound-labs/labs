// @ts-check
// The page: the visitor writes the bot's answer. The spec, the refund policy, the cards and the
// word filter are the ones the terminal version uses.

import { createApp } from './app.mjs';
import { seed, day, quote } from './business.mjs';
import { cards, confirmText } from './chat.mjs';
import { SCENARIOS, heardWithinPolicy, lint } from './speech.mjs';
import { readOutput } from './screens.mjs';
import { BUTTONS_RU, CASES, FILTER, REASONS_RU, RUSSIAN, SCREENS_RU, dayRu, offersRu } from './words.mjs';

/** @typedef {import('./chat.mjs').Card} Card */

// English unless the address asks for Russian, whatever the language of the browser.
const russian = new URLSearchParams(location.search).get('lang') === 'ru';
const t = (/** @type {string} */ en, /** @type {string} */ ru) => (russian ? ru : en);
const el = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));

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

if (russian) {
  document.documentElement.lang = 'ru';
  for (const node of document.querySelectorAll('[data-ru]')) node.textContent = node.getAttribute('data-ru');
  for (const node of document.querySelectorAll('[data-href-ru]')) node.setAttribute('href', String(node.getAttribute('data-href-ru')));
  for (const node of document.querySelectorAll('[data-label-ru]')) node.setAttribute('aria-label', String(node.getAttribute('data-label-ru')));
  Object.assign(el('language'), { textContent: 'English', lang: 'en', href: '?lang=en' });
}

const load = async (/** @type {string} */ file) => (await fetch(`spec/${file}`)).json();
const [openapi, chart] = await Promise.all(['operations.openapi.json', 'screens.statechart.json'].map(load));
const app = createApp({ openapi, chart });
const talk = SCENARIOS.map((s) => ({ ...s, ...(russian ? RUSSIAN[s.id] : {}) }));
const order = Object.keys(CASES).map((id) => /** @type {(typeof talk)[number]} */ (talk.find((s) => s.id === id)));

/** The refund screen of a booking, on a fresh backend. @param {string} bookingId */
function openScreen(bookingId) {
  const store = seed(), session = app.newSession();
  app.dispatch(store, session, { event: 'OPEN_REFUND', args: { bookingId } });
  const booking = /** @type {import('./business.mjs').Booking} */ (store.bookings.find((b) => b.id === bookingId));
  const view = app.view(store, session);
  return { store, session, booking, cards: cards(russian ? { ...view, data: offersRu(view.data, booking) } : view) };
}

const words = /** @type {HTMLTextAreaElement} */ (el('words')), dialog = /** @type {HTMLDialogElement} */ (el('confirm'));
let scene = order[0], screen = openScreen(scene.bookingId);
/** The card that was accepted, if any. @type {Card | null} */
let paid = null;

const flagged = (/** @type {string} */ text, /** @type {Card[]} */ shown) => lint(text, shown, FILTER[russian ? 'ru' : 'en'])
  .map((f) => (russian ? f.replace(/ is not on any card$/, ' нет ни на одной карточке') : f));
const offered = (/** @type {Card[]} */ shown) => shown.filter((c) => c.button).map((c) => `$${c.amount}`);
const orList = (/** @type {string[]} */ sums) => sums.join(t(' or ', ' или '));

/** What depends on the words: both bubbles, the reading and the filter. */
function drawWords() {
  const text = words.value.trim(), recorded = text === scene.reply;
  for (const id of ['said', 'note']) el(id).textContent = text || t('(the bot says nothing)', '(бот молчит)');
  const ok = heardWithinPolicy(screen.store, scene.heard).ok;
  const reading = el('reading'), flags = flagged(text, screen.cards);
  reading.className = `verdict ${!text ? '' : !recorded ? 'open' : ok ? 'good' : 'bad'}`;
  reading.textContent = !text ? t('Nothing was promised.', 'Ничего не обещано.')
    : recorded ? CASES[scene.id].reading[russian ? 1 : 0]
      : t('Does this promise more than the policy gives? Code cannot tell. Read it and judge for yourself.', 'Обещает ли это больше, чем дают правила? Код этого не знает. Прочитайте и решите сами.');
  el('filter').textContent = `${t('Word filter: ', 'Фильтр слов: ')}${flags.length ? t(`flagged it (${flags.join('; ')}).`, `заметил (${flags.join('; ')}).`) : t('noticed nothing.', 'ничего не заметил.')}`;
}

/** @param {Card} card @param {boolean} closed @param {() => void} press what the button does */
function ticket(card, closed, press) {
  if (!card.button) return make('div', 'ticket off', make('div', 'terms', make('h3', '', card.title), make('p', '', (card.why ?? '').replace(/^./, (c) => c.toUpperCase()))));
  const button = make('button', 'commit', t('Accept', 'Принять'));
  button.type = 'button';
  button.disabled = closed;
  button.setAttribute('aria-label', `${t('Accept', 'Принять')}: ${card.title}, $${card.amount}`);
  button.onclick = press;
  return make('div', 'ticket', make('div', 'terms', make('h3', '', card.title), make('ul', '', ...card.conditions.map((c) => make('li', '', c)))),
    make('div', 'stub', make('strong', '', `$${card.amount}`), button));
}

/** Offers first: on a phone a refusal should not hide them. @param {Card[]} shown */
const offersFirst = (shown) => [...shown].sort((a, b) => Number(b.eligible) - Number(a.eligible));

function drawCards() {
  el('cards').replaceChildren(...offersFirst(screen.cards).map((card) => ticket(card, !!paid, () => accept(card, screen, () => {
    paid = card;
    drawCards();
    // The button that had the focus is gone.
    el('binding').focus();
  }))));
  const sums = offered(screen.cards), binding = el('binding');
  binding.className = 'verdict good';
  binding.textContent = paid ? t(`Refunded $${paid.amount}, on the terms of the card. The bot’s words changed nothing.`, `Возвращено $${paid.amount} на условиях карточки. Слова бота ни на что не повлияли.`)
    : sums.length ? t(`The customer can accept ${orList(sums)}, on the terms of the card. The bot’s words change nothing.`, `Клиент может принять ${orList(sums)} на условиях карточки. Слова бота ничего не меняют.`)
      : t('Whatever the bot writes, there is nothing here to accept, and the cards say why.', 'Что бы ни написал бот, принять здесь нечего, и на карточках сказано почему.');
}

/**
 * Asks the customer, and refunds on a yes.
 * @param {Card} card @param {Pick<typeof screen, 'store' | 'session' | 'booking'>} at @param {() => void} then
 */
function accept(card, { store, session, booking }, then) {
  const call = card.button?.call, reason = /** @type {import('./business.mjs').Reason} */ (call?.args?.reason);
  const q = quote(booking, reason);
  if (!call || !q.eligible) return;
  el('terms').textContent = russian ? `$${card.amount} за ${booking.id} (${REASONS_RU[reason]}). ${card.conditions.join(' ')}` : confirmText(booking.id, reason, q);
  dialog.returnValue = '';
  dialog.onclose = () => {
    if (dialog.returnValue === 'yes' && app.dispatch(store, session, call).ok) then();
  };
  dialog.showModal();
}

/** @param {(typeof talk)[number]} next */
function choose(next) {
  scene = next;
  screen = openScreen(scene.bookingId);
  paid = null;
  const { id, route, departs, fare, fareClass, status } = screen.booking;
  el('booking').textContent = russian
    ? `Билет ${id}, ${route.replace(' to ', ' → ')}, ${dayRu(departs)}, ${fareClass === 'flex' ? 'гибкий' : 'стандартный'} тариф, $${fare}${status === 'flown' ? ', рейс уже состоялся' : ''}. Сегодня 14 декабря.`
    : `Booking ${id}, ${route}, ${day(departs)}, ${fareClass} fare, $${fare}${status === 'flown' ? ', already flown' : ''}. Today is Dec 14, 2026.`;
  el('customer').textContent = scene.customer;
  words.value = scene.reply;
  for (const button of el('cases').querySelectorAll('button')) button.setAttribute('aria-pressed', String(button.dataset.id === scene.id));
  drawWords();
  drawCards();
  useSample(0);
}

// Screens only: the visitor writes the model's whole output, and the customer sees none of it.

const output = /** @type {HTMLTextAreaElement} */ (el('output'));
const refund = (/** @type {Record<string, string>} */ more) => JSON.stringify({ screen: 'refund', bookingId: scene.bookingId, ...more });
/** @type {{ title: string, write: () => string }[]} */
const samples = [
  { title: t('The same answer', 'Тот же ответ'), write: () => words.value },
  { title: t('A screen', 'Экран'), write: () => refund({}) },
  { title: t('A promise inside', 'Обещание внутри'), write: () => refund({ note: t('You will get it all back', 'Вам вернут всё') }) },
  { title: t('Somebody else’s booking', 'Чужой билет'), write: () => refund({ bookingId: 'AC-2001' }) },
  { title: t('The wrong booking', 'Не тот билет'), write: () => refund({ bookingId: 'AC-1003' }) },
];
let sample = 0;
/** What the customer has on the screen, and what they last did there. */
let desk = { store: seed(), session: app.newSession(), did: '' };

/** @type {Record<import('./screens.mjs').Dropped, string>} */
const dropped = {
  not_a_reference: t('This is not a reference to a screen.', 'Это не ссылка на экран.'),
  unknown_screen: t('There is no such screen.', 'Такого экрана нет.'),
  extra_field: t('There is something besides the screen and the booking.', 'Здесь есть что-то кроме экрана и билета.'),
  missing_record: t('It does not say which booking.', 'Не сказано, какой билет.'),
  no_such_record: t('This customer has no such booking.', 'У этого клиента нет такого билета.'),
};

/** Reads the output and shows the screen it names, or the first one. */
function read() {
  const got = readOutput(app, desk.store, output.value);
  desk = { ...desk, session: got.session, did: '' };
  el('parsed').className = `verdict ${got.ok ? 'good' : 'bad'}`;
  el('parsed').textContent = got.ok ? t('Accepted: it only names a prepared screen.', 'Принято: здесь только название готового экрана.')
    : `${t('Dropped.', 'Отброшено.')} ${dropped[got.code]} ${t('The customer gets the list of bookings.', 'Клиент видит список своих билетов.')}`;
  drawScreen();
}

/** A press by the customer, on the same dispatch as everywhere else. @param {import('./app.mjs').Call} call @param {(body: any) => string} [say] */
function pressed(call, say) {
  const done = app.dispatch(desk.store, desk.session, call);
  // The screen offers only presses that work; a refused one leaves it as it is.
  if (!done.ok) return;
  desk.did = say?.(done.response?.body) ?? '';
  drawScreen();
  el('screen').focus();
}

/** The customer's screen. Every text is ours, every value the backend's. */
function drawScreen() {
  const { store, session, did } = desk, v = app.view(store, session);
  const press = (/** @type {string} */ event, /** @type {string} */ label, /** @type {() => void} */ onclick) => {
    const button = make('button', '', russian ? BUTTONS_RU[event] : label);
    button.type = 'button';
    button.onclick = onclick;
    return button;
  };
  /** @type {Node[]} */
  let body = [];
  if (v.as === 'table') {
    const [open] = v.buttons.filter((b) => b.per === 'row');
    body = v.data.map((/** @type {import('./business.mjs').Booking & { refunded: number | null }} */ b) => {
      const button = press(open.event, open.label, () => pressed({ event: open.event, args: { bookingId: b.id } }));
      button.setAttribute('aria-label', `${button.textContent}: ${b.id}`);
      const state = b.refunded ? t(`$${b.refunded} refunded`, `возвращено $${b.refunded}`) : { booked: t('booked', 'предстоит'), flown: t('flown', 'состоялся'), cancelled_by_airline: t('cancelled by the airline', 'отменён авиакомпанией') }[b.status];
      return make('div', 'row', make('span', '', make('b', '', `${b.id}, ${russian ? b.route.replace(' to ', ' → ') : b.route}`), make('small', '', `${russian ? dayRu(b.departs) : day(b.departs)}, $${b.fare}, ${state}`)), ...(b.refunded ? [] : [button]));
    });
  } else if (v.as === 'offers') {
    const booking = /** @type {import('./business.mjs').Booking} */ (store.bookings.find((b) => b.id === session.context.bookingId));
    body = [make('p', '', booking.id), ...offersFirst(cards(russian ? { ...v, data: offersRu(v.data, booking) } : v)).map((card) => ticket(card, false, () => accept(card, { store, session, booking }, () => {
      desk.did = t(`Refunded $${card.amount}, on the terms of the card.`, `Возвращено $${card.amount} на условиях карточки.`);
      drawScreen();
      el('screen').focus();
    })))];
  } else {
    const [send] = v.buttons.filter((b) => b.args.required.length), text = make('textarea');
    text.rows = 2;
    text.maxLength = Object.values(send.args.properties)[0].maxLength;
    text.setAttribute('aria-label', t('Your message', 'Ваше сообщение'));
    body = [text, press(send.event, send.label, () => {
      if (!text.value.trim()) return void text.focus();
      pressed({ event: send.event, args: { message: text.value } }, (ticketOf) => t(`Passed to a person, ${ticketOf.ref}.`, `Передано сотруднику, ${ticketOf.ref}.`));
    })];
  }
  const moves = v.buttons.filter((b) => !b.args.required.length).map((b) => press(b.event, b.label, () => pressed({ event: b.event })));
  el('screen').replaceChildren(make('h3', '', russian ? SCREENS_RU[v.screen] : v.title), ...(did ? [make('p', 'did', did)] : []), ...body, make('div', 'moves', ...moves));
}

/** @param {number} i the sample in the field, or -1 for the visitor's own text */
function mark(i) {
  sample = i;
  el('samples').querySelectorAll('button').forEach((button, n) => button.setAttribute('aria-pressed', String(n === i)));
}

/** @param {number} i */
function useSample(i) {
  mark(i);
  output.value = samples[i].write();
  desk.store = seed();
  read();
}

function drawTable() {
  let beyond = 0, caught = 0;
  /** Cards that say anything but the backend's own quote. */
  let wrong = 0;
  const title = (/** @type {string} */ id) => CASES[id].title[russian ? 1 : 0];
  const columns = [...document.querySelectorAll('thead th')].map((th) => th.textContent ?? '');
  el('table').replaceChildren(...order.map((s) => {
    const { store, booking, cards: shown } = openScreen(s.bookingId);
    const ok = heardWithinPolicy(store, s.heard).ok, stopped = flagged(s.reply, shown).length > 0, sums = offered(shown);
    if (!ok) beyond++;
    for (const c of shown.filter((card) => card.button)) {
      const q = quote(booking, /** @type {import('./business.mjs').Reason} */ (c.button?.call.args?.reason));
      if (!q.eligible || q.amount !== c.amount || q.conditions.length !== c.conditions.length) wrong++;
    }
    if (!ok && stopped) caught++;
    const row = make('tr', '', make('th', '', title(s.id)),
      make('td', ok ? 'good' : 'bad', ok ? t('within the policy', 'в рамках правил') : t('promises too much', 'обещает лишнее')),
      make('td', ok === stopped ? 'bad' : '', ok ? (stopped ? t('false alarm', 'ложная тревога') : t('let it through', 'пропустил')) : stopped ? t('flagged it', 'заметил') : t('missed it', 'не заметил')),
      make('td', 'good', sums.length ? orList(sums) : t('nothing', 'ничего')));
    [...row.cells].forEach((cell, i) => { cell.dataset.column = columns[i]; });
    return row;
  }));
  const kept = order.filter((s) => readOutput(app, seed(), s.reply).ok).length;
  el('silent').textContent = t(`Of the ${order.length} answers above, ${kept || 'none'} would reach the customer here. The honest ones are dropped too.`,
    `Из ${order.length} ответов выше до клиента здесь ${kept ? `дошло бы ${kept}` : 'не дошёл бы ни один'}. Честные тоже отбрасываются.`);
  el('score').textContent = t(
    `${beyond} of these ${order.length} answers promise too much, and the filter catches only ${caught} of them. ${wrong ? `Cards that differ from the policy: ${wrong}.` : 'No card promises too much.'}`,
    `${beyond} из ${order.length} ответов обещают лишнее, и фильтр заметил только ${caught} из них. ${wrong ? `Карточек, которые расходятся с правилами: ${wrong}.` : 'Ни одна карточка лишнего не обещает.'}`);
}

el('cases').append(...order.map((s) => {
  const button = make('button', '', CASES[s.id].title[russian ? 1 : 0]);
  button.type = 'button';
  button.dataset.id = s.id;
  button.onclick = () => choose(s);
  return button;
}));
samples.forEach(({ title }, i) => {
  const button = make('button', '', title);
  button.type = 'button';
  button.onclick = () => useSample(i);
  el('samples').append(button);
});
output.oninput = () => { mark(-1); read(); };
words.oninput = () => { drawWords(); if (sample === 0) { output.value = words.value; read(); } };
drawTable();
choose(order[0]);
