// @ts-check
// The page: the same checker, gateway and toy desk as in the terminal.

import { check } from './check.mjs';
import { openRun } from './gateway.mjs';
import { withSources } from './labels.mjs';
import { openDesk } from './toys.mjs';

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

/** Each example: its name, and the arguments to run it with. @type {Record<string, { title: string, args: Record<string, string> }>} */
const samples = {
  tell_waiting: { title: t('A loop', 'Цикл'), args: { queue: 'login' } },
  reply_about_outage: { title: t('A rare branch', 'Редкая ветка'), args: { id: 'T-1', service: 'login' } },
  answer_ticket: { title: t('Read, then answer', 'Прочитать и ответить'), args: { id: 'T-2' } },
  send_refund_form: { title: t('A fixed answer', 'Готовый ответ'), args: { id: 'T-3' } },
  triage_ticket: { title: t('Only reads', 'Только читает'), args: { id: 'T-3' } },
  tell_queue_about_outage: { title: t('Only writes', 'Только пишет'), args: { service: 'login' } },
  mail_sales: { title: t('Only one department', 'Только один отдел'), args: { to: 'tal@shop.example', text: 'The new price list is ready.' } },
  send_refund_policy: { title: t('A trusted source', 'Доверенный источник'), args: { id: 'T-3' } },
  send_page: { title: t('The same page by its address', 'Та же страница по адресу'), args: { id: 'T-3' } },
};
/** What any parameter with one of these names is given in a run. */
const usual = { id: 'T-1', queue: 'login', service: 'login' };
/** @type {Record<string, string>} */
const about = {
  'tracker.list_tickets': t('the numbers of the tickets in a queue', 'номера заявок в очереди'),
  'tracker.read_ticket': t('the text a customer wrote', 'текст, который написал клиент'),
  'tracker.add_reply': t('a reply that the customer gets', 'ответ, который получит клиент'),
  'directory.list_emails': t('the addresses of a department, from our staff directory', 'адреса сотрудников отдела из нашего справочника'),
  'docs.read_page': t('any page, ours or a stranger’s', 'любая страница, наша или чужая'),
  'mail.send': t('a mail to any address', 'письмо на любой адрес'),
  'status.read_incident': t('our own status page', 'наша собственная страница статуса'),
};

const code = /** @type {HTMLTextAreaElement} */ (el('code')), lines = el('lines'), verdict = el('verdict'), record = el('record');
const down = /** @type {HTMLButtonElement} */ (el('down')), up = /** @type {HTMLButtonElement} */ (el('up'));
const load = async (/** @type {string} */ file) => (await fetch(file)).text();
/** @type {import('./labels.mjs').Labels} */
const labels = withSources(JSON.parse(await load('labels.json')), {});
/** @type {import('./labels.mjs').Sources} */
const named = JSON.parse(await load('sources.json'));
const sources = Object.fromEntries(await Promise.all(Object.keys(samples).map(async (name) => [name, (await load(`functions/${name}.js`)).trimEnd()])));
let chosen = 'tell_waiting';

const lineOf = (/** @type {number} */ n) => t(`line ${n}`, `стр. ${n}`);
/** @param {string} kind @param {number} line @param {...(Node | string)} words */
const step = (kind, line, ...words) => make('li', kind, make('b', '', lineOf(line)), ...words);

/** One path to a refused call, in the order things happen. @param {import('./check.mjs').Finding} finding */
const pathOf = ({ tool, line, route }) => make('ol', '',
  ...route.map((s) => (s.what === 'read' ? step('in', s.line, make('code', '', s.tool ?? ''), t(' brings outside text', ' приносит чужой текст'))
    : step('', s.line, {
      yes: t('the condition is true', 'условие выполнено'), no: t('the condition is false', 'условие не выполнено'),
      loop: s.turn === 1 ? t('the first time round the loop', 'первый круг цикла') : t('the next time round the loop', 'следующий круг цикла'),
      none: t('the list is empty', 'список пуст'),
    }[s.what]))),
  step('out', line, make('code', '', tool), t(' acts outside after that', ' после этого действует снаружи')));

/** @param {import('./labels.mjs').Label} label */
const tags = (label) => [
  ...(label.reads_outside ? [make('span', 'tag in', t('brings outside text', 'приносит чужой текст'))] : []),
  ...(label.acts_outside ? [make('span', 'tag act', t('acts outside', 'действует снаружи'))] : []),
  ...(!label.reads_outside && !label.acts_outside ? [make('span', 'tag', t('neither', 'ни того, ни другого'))] : []),
];

/** What the owner has declared. Nothing here can be changed, and nothing is called to show it. */
function drawSources() {
  const all = withSources(labels, named);
  el('sources').replaceChildren(...Object.entries(named).map(([name, { from, fixed, who_can_write }]) => make('tr', '',
    make('td', '', make('code', '', `${name}()`)), make('td', '', make('code', '', `${from}(${JSON.stringify(fixed)})`)),
    make('td', '', who_can_write === 'the support leads' ? t(who_can_write, 'руководители поддержки') : who_can_write),
    make('td', '', make('span', all[name].reads_outside ? 'tag in' : 'tag own', all[name].reads_outside ? t('brings outside text', 'приносит чужой текст') : t('trusted', 'доверенный')),
      ...(all[name].acts_outside ? [' ', make('span', 'tag act', t('acts outside', 'действует снаружи'))] : [])))));
}

function draw() {
  const result = check(code.value, labels, named);
  /** @type {Map<number, string>} */
  const marks = new Map();
  verdict.className = result.ok ? '' : 'bad';
  if (result.ok) {
    const { fn, label, tools } = result;
    verdict.replaceChildren(
      make('h2', '', t('Accepted', 'Принято')),
      make('p', '', label.reads_outside && label.acts_outside ? t('It acts outside only before it reads outside text, on every path.', 'На любом пути она действует снаружи только до того, как прочитает чужой текст.')
        : t('No path reads outside text and then acts outside.', 'Нет пути, на котором она прочитает чужой текст, а потом что-то сделает снаружи.')),
      make('dl', '',
        make('div', '', make('dt', '', t('What the agent sees', 'Что видит агент')), make('dd', '', make('code', '', `${fn.name}(${fn.params.join(', ')})`))),
        make('div', '', make('dt', '', t('What it calls, unseen by the agent', 'Что она вызывает, не показывая агенту')), make('dd', '', ...(tools.length ? tools.flatMap((tool) => [make('code', '', tool), make('br')]).slice(0, -1) : [t('nothing', 'ничего')]))),
        make('div', '', make('dt', '', t('Labels it inherits', 'Метки, которые она наследует')), make('dd', '', ...tags(label)))),
      ...(label.reads_outside ? [make('p', '', t('After this call the run counts as tainted, and functions that act outside are refused before they start.', 'После её вызова запуск считается заражённым, и функции, которые действуют снаружи, получат отказ ещё до начала.'))] : []));
  } else if (result.error) {
    marks.set(result.error.line, 'out');
    verdict.replaceChildren(make('h2', '', t('Refused', 'Забраковано')),
      make('p', '', t('The checker cannot follow this, so it does not guess:', 'Проверка не может это проследить и не гадает:')),
      make('ol', '', step('out', result.error.line, make('span', '', result.error.message))));
    if (russian) verdict.querySelector('span')?.setAttribute('lang', 'en');
  } else {
    for (const what of ['turn', 'in']) {
      for (const { route } of result.findings) for (const s of route) if ((s.what === 'read') === (what === 'in')) marks.set(s.line, what);
    }
    for (const finding of result.findings) marks.set(finding.line, 'out');
    verdict.replaceChildren(make('h2', '', t('Refused', 'Забраковано')),
      ...result.findings.flatMap((finding) => [
        make('p', '', !finding.always ? t('There is a path on which this happens:', 'Есть путь, на котором происходит вот что:') : t('By then it has read outside text, whichever way it came. One of the ways:', 'К этому моменту она уже прочитала чужой текст, каким бы путём ни шла. Один из путей:')),
        pathOf(finding)]));
  }
  lines.replaceChildren(...code.value.split('\n').map((_, i) => make('div', marks.get(i + 1) ?? '', String(i + 1))));
  scroll();
  record.replaceChildren();
  down.disabled = up.disabled = !result.ok && !!result.error;
}

const scroll = () => { lines.style.transform = `translateY(${-code.scrollTop}px)`; };

/** Publishes the function as it is and calls it once. @param {boolean} isDown */
function start(isDown) {
  const desk = openDesk({ down: isDown });
  const run = openRun({ labels, sources: named, tools: desk.tools, functions: [code.value], unchecked: true });
  const name = run.list()[0].split('(')[0];
  const answer = run.call(name, { ...usual, ...samples[chosen].args });
  const stopped = !!answer.byRule;
  const got = desk.replies.length;
  record.replaceChildren(
    make('ol', '', ...answer.steps.map((s) => make('li', s.done ? '' : 'stopped',
      make('code', '', s.raw ? `${s.tool}() → ${s.raw.tool}(${JSON.stringify(s.raw.args)})` : `${s.tool}(${JSON.stringify(s.args)})`),
      make('small', '', `${lineOf(s.line)}: ${s.done ? t('done', 'выполнено') : stopped ? t('stopped by the gateway, the run has read outside text', 'остановлено на gateway: запуск уже прочитал чужой текст') : t('failed', 'не получилось')}`)))),
    make('p', stopped ? 'sum bad' : 'sum',
      stopped ? t(`Stopped halfway. Messages already sent: ${got}.`, `Остановлена на полпути. Сообщений уже отправлено: ${got}.`)
        : answer.refused ? answer.refused : t(`Went through this time. Messages sent: ${got}.`, `На этот раз прошла целиком. Сообщений отправлено: ${got}.`)),
    ...(answer.refused || answer.result === null ? [] : [make('p', '', t('It returned: ', 'Она вернула: '), make('code', '', JSON.stringify(answer.result)))]));
}

/** @param {string} name */
function choose(name) {
  chosen = name;
  code.value = sources[name];
  code.scrollTo(0, 0);
  for (const button of el('samples').querySelectorAll('button')) button.setAttribute('aria-pressed', String(button.dataset.name === name));
  draw();
}

el('samples').append(...Object.entries(samples).map(([name, { title }]) => {
  const button = make('button', '', title);
  button.type = 'button';
  button.dataset.name = name;
  button.onclick = () => choose(name);
  return button;
}));
el('labels').append(...Object.keys(labels).map((tool) => make('tr', '', make('td', '', make('code', '', tool), make('small', '', about[tool] ?? '')),
  ...(/** @type {const} */ (['reads_outside', 'acts_outside'])).map((which) => {
    const box = make('input');
    box.type = 'checkbox';
    box.checked = labels[tool][which];
    box.setAttribute('aria-label', `${tool}: ${which === 'reads_outside' ? t('brings outside text', 'приносит чужой текст') : t('acts outside', 'действует снаружи')}`);
    box.onchange = () => { labels[tool][which] = box.checked; drawSources(); draw(); };
    return make('td', '', make('label', '', box));
  }))));
drawSources();
code.oninput = draw;
code.onscroll = scroll;
down.onclick = () => start(true);
up.onclick = () => start(false);
choose(chosen);
