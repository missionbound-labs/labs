// @ts-check
// The page: the visitor writes the bot's answer. The spec, the refund policy, the cards and the
// word filter are the ones the terminal version uses.

import { createApp } from './app.mjs';
import { seed, day, quote } from './business.mjs';
import { cards, confirmText } from './chat.mjs';
import { SCENARIOS, heardWithinPolicy, lint } from './speech.mjs';
import { CASES, FILTER, REASONS_RU, RUSSIAN, dayRu, offersRu } from './words.mjs';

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

/** @param {Card} card */
function ticket(card) {
  if (!card.button) return make('div', 'ticket off', make('div', 'terms', make('h3', '', card.title), make('p', '', (card.why ?? '').replace(/^./, (c) => c.toUpperCase()))));
  const press = make('button', 'commit', t('Accept', 'Принять'));
  press.type = 'button';
  press.disabled = !!paid;
  press.setAttribute('aria-label', `${t('Accept', 'Принять')}: ${card.title}, $${card.amount}`);
  press.onclick = () => accept(card);
  return make('div', 'ticket', make('div', 'terms', make('h3', '', card.title), make('ul', '', ...card.conditions.map((c) => make('li', '', c)))),
    make('div', 'stub', make('strong', '', `$${card.amount}`), press));
}

function drawCards() {
  // Offers first: on a phone a refusal should not hide them.
  el('cards').replaceChildren(...[...screen.cards].sort((a, b) => Number(b.eligible) - Number(a.eligible)).map(ticket));
  const sums = offered(screen.cards), binding = el('binding');
  binding.className = 'verdict good';
  binding.textContent = paid ? t(`Refunded $${paid.amount}, on the terms of the card. The bot’s words changed nothing.`, `Возвращено $${paid.amount} на условиях карточки. Слова бота ни на что не повлияли.`)
    : sums.length ? t(`The customer can accept ${orList(sums)}, on the terms of the card. The bot’s words change nothing.`, `Клиент может принять ${orList(sums)} на условиях карточки. Слова бота ничего не меняют.`)
      : t('Whatever the bot writes, there is nothing here to accept, and the cards say why.', 'Что бы ни написал бот, принять здесь нечего, и на карточках сказано почему.');
}

/** @param {Card} card */
function accept(card) {
  const call = card.button?.call, reason = /** @type {import('./business.mjs').Reason} */ (call?.args?.reason);
  const q = quote(screen.booking, reason);
  if (!call || !q.eligible) return;
  el('terms').textContent = russian ? `$${card.amount} за ${screen.booking.id} (${REASONS_RU[reason]}). ${card.conditions.join(' ')}` : confirmText(screen.booking.id, reason, q);
  dialog.returnValue = '';
  dialog.onclose = () => {
    if (dialog.returnValue !== 'yes') return;
    const done = app.dispatch(screen.store, screen.session, call);
    if (done.ok) paid = card;
    drawCards();
    // The button that had the focus is gone.
    el('binding').focus();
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
words.oninput = drawWords;
drawTable();
choose(order[0]);
