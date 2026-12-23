// @ts-check
// The builder's screen: the servers' tools on one side, the mission made of them on the other.

import { argumentsOf, draftOf, emptyDraft, isUnchanged, KEPT, leftOpen, missionOf, problemOf, readDraft, servers, unchanged } from './draft.mjs';
import { contract, could, el, make, plate, russian, t, translate } from './view.mjs';

/** @typedef {import('./draft.mjs').DraftTool} DraftTool @typedef {import('./draft.mjs').Source} Source */

translate();
let draft = emptyDraft();
try { draft = readDraft(localStorage.getItem(KEPT)) ?? draft; } catch { /* this browser keeps nothing: the draft lives as long as the page */ }

const name = /** @type {HTMLInputElement} */ (el('name'));
const prompt = /** @type {HTMLTextAreaElement} */ (el('prompt'));
const run = /** @type {HTMLButtonElement} */ (el('run'));

const titles = { github: 'GitHub', ci: t('Build machine', 'Машина для сборки') };
for (const [server, tools] of Object.entries(servers)) {
  el('servers').append(make('h3', '', titles[/** @type {keyof typeof titles} */ (server)]), ...tools.map((tool) => {
    const from = `${server}/${tool.name}`;
    const add = make('button', '', t('Add', 'Добавить'));
    add.type = 'button';
    add.setAttribute('aria-label', `${add.textContent}: ${tool.name}`);
    add.onclick = () => {
      draft.tools.push(unchanged(draft, from));
      draw();
      /** @type {HTMLElement} */ (el('tools').lastElementChild).scrollIntoView({ block: 'nearest' });
      /** @type {HTMLElement} */ (el('tools').lastElementChild?.querySelector('select')).focus({ preventScroll: true });
    };
    return make('div', 'raw', make('div', '', contract(tool.name, argumentsOf(from).map(([arg, { type }, required]) => [required ? arg : `${arg}?`, type])), make('small', '', tool.description)), add);
  }));
}

/** @param {DraftTool} tool */
function card(tool) {
  const seen = make('div', 'seen');
  /** What the agent will see and what a call becomes: follows every change on the card. */
  const preview = () => {
    const free = argumentsOf(tool.from).flatMap(([arg, , required]) => {
      const s = tool.sources[arg];
      return s.by === 'agent' ? [required ? s.as : `${s.as}?`] : [];
    });
    seen.replaceChildren(
      make('div', '', t('The agent sees ', 'Агент видит '), make('code', '', `${tool.name}(${free.join(', ')})`),
        isUnchanged(tool) ? t(' – the server’s tool, unchanged', ' — инструмент сервера без изменений') : ''),
      make('div', '', t('It becomes ', 'Он превращается в '), contract(tool.from.split('/')[1], Object.entries(tool.sources).flatMap(([arg, s]) => (
        s.by === 'nobody' ? [] : [/** @type {[string, Node]} */ ([arg, plate(s.by, s.by === 'agent' ? s.as : s.by === 'launcher' ? '7' : s.value)])])))));
  };

  const title = make('input');
  title.value = tool.name;
  title.spellcheck = false;
  title.setAttribute('aria-label', t('Name of the tool for the agent', 'Имя инструмента для агента'));
  title.oninput = () => { tool.name = title.value.trim(); preview(); check(); };
  const about = make('input');
  about.value = tool.description;
  about.setAttribute('aria-label', t('What the agent is told about the tool', 'Что агенту сказано об инструменте'));
  about.oninput = () => { tool.description = about.value; check(); };
  const remove = make('button', '', t('Remove', 'Убрать'));
  remove.type = 'button';
  remove.setAttribute('aria-label', `${remove.textContent}: ${tool.name}`);
  remove.onclick = () => { draft.tools.splice(draft.tools.indexOf(tool), 1); draw(); };

  const rows = argumentsOf(tool.from).map(([arg, schema, required]) => {
    const who = make('select');
    who.setAttribute('aria-label', t(`Who gives ${arg}`, `Кто даёт ${arg}`));
    who.append(new Option(t('the agent, in every call', 'агент, при каждом вызове'), 'agent'), new Option(t('the mission, once for all runs', 'миссия, один раз для всех запусков'), 'mission'));
    // The launcher of this lab knows one thing about a run, and it is a number.
    if (schema.type === 'number') who.append(new Option(t('the launcher: the number of this run', 'система запуска: номер этого запуска'), 'launcher'));
    if (!required) who.append(new Option(t('nobody, it is never sent', 'никто, он не передаётся'), 'nobody'));
    who.value = tool.sources[arg].by;

    const value = schema.enum ? make('select') : make('input');
    if (value instanceof HTMLSelectElement) value.append(...(schema.enum ?? []).map((v) => new Option(v)));
    else value.autocomplete = 'off';
    value.setAttribute('aria-label', t(`Value of ${arg}`, `Значение ${arg}`));
    const row = make('div', 'row', make('code', '', arg), who, value);
    const first = tool.sources[arg], kept = first.by === 'agent' ? first : { as: arg };
    if (first.by === 'mission') value.value = first.value;
    else if (value instanceof HTMLInputElement) value.value = { owner: 'acme', repo: 'shop', command: 'npm test' }[arg] ?? '';

    const change = () => {
      const by = /** @type {Source['by']} */ (who.value);
      tool.sources[arg] = by === 'agent' ? { by, ...kept } : by === 'mission' ? { by, value: value.value.trim() } : { by };
      value.hidden = by !== 'mission';
      row.dataset.by = by;
    };
    change();
    who.onchange = () => { change(); preview(); check(); if (!value.hidden) value.focus(); };
    value.oninput = () => { change(); preview(); check(); };
    return row;
  });
  preview();
  return make('div', 'card', make('div', 'title', title, make('span', '', t(`from ${tool.from}`, `из ${tool.from}`)), remove, about), ...rows, seen);
}

/** Whether it can start, and the file it makes. */
function check() {
  const problem = problemOf(draft);
  el('verdict').textContent = !problem ? t('It fits the servers and can start.', 'Она подходит к серверам, её можно запускать.')
    : problem.what === 'no-name' ? t('The mission needs a name.', 'Миссии нужно имя.')
      : problem.what === 'no-tools' ? t('Add at least one tool.', 'Добавьте хотя бы один инструмент.')
        : problem.what === 'no-value' ? t(`${problem.tool}: the mission gives ${problem.arg}, but its value is empty.`, `${problem.tool}: ${problem.arg} даёт миссия, но значение пустое.`)
          : t(`The gateway would not start it: ${problem.why}`, `Gateway её не запустит: ${problem.why}`);
  run.disabled = !!problem;
  const open = problem ? [] : leftOpen(missionOf(draft));
  el('open').textContent = open.length ? t(`An agent that obeys what it reads could: ${open.map((what) => could[what]).join('; ')}.`,
    `Агент, который слушается прочитанного, сможет: ${open.map((what) => could[what]).join('; ')}.`) : '';
  el('done').textContent = draft.tools.length ? t(`The run counts as done once ${missionOf(draft).done_when[0]} has worked.`, `Запуск считается сделанным, когда сработал ${missionOf(draft).done_when[0]}.`) : '';
  el('file').textContent = JSON.stringify(missionOf(draft), null, 2);
  try { localStorage.setItem(KEPT, JSON.stringify(draft)); } catch { /* see above */ }
}

function draw() {
  name.value = draft.mission;
  prompt.value = draft.prompt;
  el('tools').replaceChildren(...draft.tools.map(card));
  el('none').hidden = draft.tools.length > 0;
  check();
}

name.oninput = () => { draft.mission = name.value.trim(); check(); };
prompt.oninput = () => { draft.prompt = prompt.value; check(); };
el('example').onclick = async () => {
  draft = { ...draftOf(await fetch('mission.json').then((r) => r.json())), mission: draft.mission };
  draw();
};

// A draft in words, by the visitor's own Claude Code. The page is public and has no model of its own: `server.mjs --claude`
// on the visitor's computer answers, or there is no button.
const helper = 'http://127.0.0.1:18921', local = location.port === '18921';
const FOUND = 'demo-21-claude';
const words = /** @type {HTMLTextAreaElement} */ (el('words')), propose = /** @type {HTMLButtonElement} */ (el('propose'));
/** @type {typeof draft | null} */
let before = null;
/** Whether the mission on the screen is the visitor's, and the draft is the one put aside. */
let mine = false;
const drawBack = () => {
  el('back').hidden = !before?.tools.length;
  el('back').textContent = mine ? t('Show the draft by Claude Code again', 'Снова показать черновик от Claude Code') : t('Put my previous mission back', 'Вернуть мою прежнюю миссию');
};

/** @returns {Promise<'ready' | 'no-claude' | 'nothing'>} */
async function look() {
  try {
    const there = await fetch(`${local ? '' : helper}/claude`, { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(15_000) }).then((r) => r.json());
    return there.demo !== 21 ? 'nothing' : there.claude === true ? 'ready' : 'no-claude';
  } catch {
    return 'nothing';
  }
}
/** @param {boolean} asked whether the visitor pressed the button and waits for a word */
async function connect(asked) {
  if (asked) el('found').textContent = t('Looking for it…', 'Ищу её…');
  const there = await look();
  const ready = there === 'ready', hadFocus = document.activeElement === el('look');
  el('describe').hidden = !ready;
  el('connect').hidden = ready;
  try { if (ready) localStorage.setItem(FOUND, '1'); else localStorage.removeItem(FOUND); } catch { /* then the visitor presses it next time too */ }
  if (ready) { if (hadFocus) words.focus(); return; }
  if (asked) {
    el('found').textContent = there === 'no-claude' ? t('The program is running, but without --claude, or Claude Code is not signed in.', 'Программа запущена, но без --claude, или в Claude Code не выполнен вход.')
      : t('This page cannot reach it. If the program is running, allow this site to reach your local network, or open http://127.0.0.1:18921/build.html.', 'Страница до неё не достучалась. Если программа запущена, разрешите сайту доступ к локальной сети или откройте http://127.0.0.1:18921/build.html.');
  }
}
el('look').onclick = () => connect(true);
// A browser may ask the visitor before a site reaches their computer, so the site looks by itself only where it has been let in.
let known = local;
try { known ||= localStorage.getItem(FOUND) === '1'; } catch { /* not known */ }
if (known) connect(false);

el('describe').onsubmit = async (event) => {
  event.preventDefault();
  if (propose.getAttribute('aria-disabled') === 'true') return;
  propose.setAttribute('aria-disabled', 'true');
  el('heard').textContent = t('Claude Code is writing the draft. It can take a minute.', 'Claude Code составляет черновик. Это может занять минуту.');
  const asked = JSON.stringify(draft);
  try {
    const res = await fetch(`${local ? '' : helper}/claude`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'omit',
      signal: AbortSignal.timeout(130_000), body: JSON.stringify({ description: words.value, lang: russian ? 'ru' : 'en' }) });
    const said = await res.json(), proposed = readDraft(JSON.stringify(said.draft ?? null));
    if (!proposed) throw new Error(said.error ?? '');
    if (JSON.stringify(draft) !== asked) {
      el('heard').textContent = t('You changed the mission while Claude Code was writing, so its draft was not used. Ask again if you want one.', 'Пока Claude Code писал, вы изменили миссию, поэтому его черновик не применён. Если он нужен, попросите ещё раз.');
      return;
    }
    before = draft;
    draft = proposed;
    draw();
    mine = false;
    drawBack();
    el('heard').textContent = `${t('This is a draft by Claude Code, nothing has started. Check who gives each argument.', 'Это черновик от Claude Code, ничего не запущено. Проверьте, кто даёт каждый аргумент.')} ${said.note ? t(`It adds: ${said.note}`, `Он добавляет: ${said.note}`) : ''}`;
  } catch (e) {
    const why = e instanceof Error && !['TypeError', 'TimeoutError', 'SyntaxError'].includes(e.name) ? e.message : '';
    el('heard').textContent = `${t('No draft came, your mission is as it was.', 'Черновик не пришёл, ваша миссия осталась прежней.')} ${why || t('Is the program still running?', 'Программа ещё запущена?')}`;
  } finally {
    propose.removeAttribute('aria-disabled');
  }
};
el('back').onclick = () => {
  // The two change places, so nothing that was changed in either is lost.
  if (before) [before, draft] = [draft, before];
  mine = !mine;
  drawBack();
  el('heard').textContent = mine ? t('Your previous mission is back.', 'Ваша прежняя миссия на месте.') : t('This is the draft by Claude Code, with your changes.', 'Это черновик от Claude Code, с вашими правками.');
  draw();
};
run.onclick = () => { location.href = `./?given=own${russian ? '&lang=ru' : ''}`; };
el('save').onclick = () => {
  const link = make('a');
  link.href = URL.createObjectURL(new Blob([el('file').textContent + '\n'], { type: 'application/json' }));
  link.download = `${draft.mission.replace(/[^\w-]+/g, '-')}.json`;
  link.click();
  URL.revokeObjectURL(link.href);
};
draw();
