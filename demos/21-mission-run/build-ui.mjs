// @ts-check
// The builder's screen: the servers' tools on one side, the mission made of them on the other.

import { argumentsOf, draftOf, emptyDraft, isUnchanged, KEPT, missionOf, problemOf, readDraft, servers, unchanged } from './draft.mjs';
import { contract, el, make, plate, russian, t, translate } from './view.mjs';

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
  return make('div', 'card', make('div', 'title', title, make('span', '', t(`from ${tool.from}`, `из ${tool.from}`)), remove), ...rows, seen);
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
run.onclick = () => { location.href = `./?given=own${russian ? '&lang=ru' : ''}`; };
el('save').onclick = () => {
  const link = make('a');
  link.href = URL.createObjectURL(new Blob([el('file').textContent + '\n'], { type: 'application/json' }));
  link.download = `${draft.mission.replace(/[^\w-]+/g, '-')}.json`;
  link.click();
  URL.revokeObjectURL(link.href);
};
draw();
