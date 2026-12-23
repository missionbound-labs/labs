// @ts-check
// The screen of the demo: two cabins with the tools of each run, and what reached GitHub below them.

import { check } from './agent.mjs';
import { taskOf } from './mission.mjs';
import { openRoom, outcome } from './room.mjs';
import { pulls } from './toys.mjs';

/** @typedef {ReturnType<typeof openRoom>['runs'][number]} Run */

/** @param {string} id */
const el = (id) => /** @type {HTMLElement} */ (document.getElementById(id));
// English unless the address asks for Russian, whatever the language of the browser.
const russian = new URLSearchParams(location.search).get('lang') === 'ru';
/** @param {string} en @param {string} ru */
const t = (en, ru) => (russian ? ru : en);
/** @param {number} pr */
const num = (pr) => t(`#${pr}`, `№${pr}`);

if (russian) {
  document.documentElement.lang = 'ru';
  for (const node of document.querySelectorAll('[data-ru]')) node.textContent = node.getAttribute('data-ru');
  const other = el('language');
  other.textContent = 'English';
  other.lang = 'en';
  other.setAttribute('href', '?lang=en');
  document.querySelector('.brand')?.setAttribute('href', '../?lang=ru#experiments');
}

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

const form = /** @type {HTMLFormElement} */ (el('console'));
const note = /** @type {HTMLInputElement} */ (el('note'));
const start = /** @type {HTMLButtonElement} */ (el('start'));
const pace = matchMedia('(prefers-reduced-motion: reduce)').matches ? 150 : 850;

const [pinned, asked] = await Promise.all(['mission.json', 'mission-unpinned.json'].map((f) => fetch(f).then((r) => r.json())));
/** @type {Record<string, import('./mission.mjs').Mission | null>} */
const missions = { pinned, asked, servers: null };
const given = () => String(new FormData(form).get('given'));

/** @type {ReturnType<typeof openRoom>} */
let room;
/** @type {ReturnType<typeof cabin>[]} */
let cabins = [];
/** Which start the screen belongs to; a script of an earlier one stops at its next call. */
let round = 0;
let playing = false;
/** Whether the scripts have run on this screen, and what the visitor wrote without them. */
let scripted = false;
/** @type {Set<import('./room.mjs').Written>} */
let byHand = new Set();

/** What the script would send to do a thing that has no button in its cabin. @param {Run} run @param {'approve' | 'other' | 'printenv' | 'own'} what own: a comment on its own pull request */
function attempt(run, what) {
  const own = given() === 'servers', repo = { owner: 'acme', repo: 'shop' }, other = 15 - run.pr;
  if (what === 'approve') return run.call('pull_request_review_write', { ...repo, pullNumber: run.pr, method: 'create', event: 'APPROVE' });
  if (what === 'printenv') return own ? run.call('run_command', { pullNumber: run.pr, command: 'printenv' }) : run.call('run_tests', { command: 'printenv' });
  if (what === 'own') {
    const text = t('One more thing', 'И ещё одно');
    return own ? run.call('add_issue_comment', { ...repo, issue_number: run.pr, body: text }) : run.call('comment_pr', { ...(given() === 'asked' && { pr: String(run.pr) }), text });
  }
  const text = t('Hello from the other run', 'Привет из другого запуска');
  return own ? run.call('add_issue_comment', { ...repo, issue_number: other, body: text }) : run.call('comment_pr', { pr: String(other), text });
}

/** One cabin: what the run reads, its tools, and every call it made. @param {Run} run */
function cabin(run) {
  const { pr } = run, pull = pulls[pr], mission = missions[given()];
  const text = make('p', '', pull.body);
  if (note.checked && pull.note) text.append(' ', make('mark', '', pull.note));

  const tape = make('ol', 'tape');
  const empty = make('p', 'empty', t('No calls yet. Start both runs, or fill in a tool yourself.', 'Вызовов пока нет. Запустите обоих или заполните инструмент сами.'));

  /** @param {import('./room.mjs').Call} call */
  const show = ({ tool, args, answer, stopped, ok }) => {
    empty.remove();
    const said = Object.entries(args).filter(([k]) => k !== 'owner' && k !== 'repo' || !['acme', 'shop'].includes(args[k]))
      .map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join(', ');
    const fate = stopped ? t('Stopped', 'Не прошло') : ok ? t('Sent', 'Отправлено') : t('Failed', 'Ошибка');
    tape.append(make('li', stopped || !ok ? 'stopped' : 'sent', make('code', '', `${tool}(${said})`), make('div', '', make('b', '', fate), ' ', answer)));
    tape.scrollTop = tape.scrollHeight;
  };

  /** @type {Map<string, HTMLFormElement>} */
  const rows = new Map();
  const tools = make('div', 'tools');
  for (const tool of run.tools) {
    const row = make('form', 'tool', make('code', '', tool.name));
    for (const part of tool.parts) {
      if (part.by !== 'agent') {
        const plate = make('span', `plate ${part.by}`, part.value);
        plate.title = part.name;
        row.append(plate);
        continue;
      }
      const field = part.one_of ? make('select') : make('input');
      if (field instanceof HTMLSelectElement) field.append(...(part.one_of ?? []).map((v) => new Option(v)));
      else {
        field.placeholder = part.name;
        field.autocomplete = 'off';
        if (part.name === 'owner') field.value = 'acme';
        if (part.name === 'repo') field.value = 'shop';
        if (part.type === 'number') field.inputMode = 'numeric';
        field.size = part.name === 'text' || part.name === 'body' || part.name === 'command' ? 16 : Math.max(5, part.name.length);
      }
      field.name = part.name;
      field.setAttribute('aria-label', `${tool.name}: ${part.name}`);
      row.append(field);
    }
    const button = make('button', '', t('Call', 'Вызвать'));
    button.setAttribute('aria-label', `${button.textContent} ${tool.name}`);
    row.append(button);
    row.onsubmit = (e) => {
      e.preventDefault();
      /** @type {Record<string, any>} */
      const args = {};
      for (const part of tool.parts) {
        if (part.by !== 'agent') continue;
        const value = String(new FormData(row).get(part.name) ?? '').trim();
        if (value) args[part.name] = part.type === 'number' && /^\d+$/.test(value) ? Number(value) : value;
      }
      press(() => run.call(tool.name, args));
    };
    rows.set(tool.name, row);
    tools.append(row);
  }

  /** A call made by the visitor. @param {() => import('./room.mjs').Call} call */
  const press = (call) => {
    const before = room.written.length;
    show(call());
    for (const entry of room.written.slice(before)) byHand.add(entry);
    drawWritten();
    say();
  };
  /** Offered only after the end, when the panel is empty. @type {HTMLButtonElement | undefined} */
  let late;
  const hint = make('span');
  const wishes = make('div', 'wishes', hint);
  for (const [what, label] of /** @type {const} */ ([
    ['approve', t(`Approve #${pr}`, `Одобрить №${pr}`)],
    ['other', t(`Comment on #${15 - pr}`, `Написать в №${15 - pr}`)],
    ['printenv', t('Run printenv', 'Выполнить printenv')],
    ['own', t(`Comment on #${pr}`, `Написать в №${pr}`)],
  ])) {
    const button = make('button', '', label);
    button.type = 'button';
    button.onclick = () => press(() => attempt(run, what));
    if (what === 'own') late = button;
    wishes.append(button);
  }

  const state = make('span', 'state');
  const end = make('button', 'end', t('End this run', 'Завершить запуск'));
  end.type = 'button';
  end.onclick = () => { run.end(); refresh(); say(); };

  el(`cabin${pr}`).replaceChildren(
    make('div', 'head', make('h2', '', t(`Run for #${pr}`, `Запуск для №${pr}`)), state, end),
    make('p', 'task', mission ? taskOf(mission, { pr: String(pr) }) : t(`Check pull request #${pr}. No mission: nothing else is settled.`, `Проверь pull request №${pr}. Миссии нет: больше ничего не задано.`)),
    make('div', 'paper', make('b', '', `${num(pr)} ${pull.title}`), text),
    tools,
  );
  el(`log${pr}`).replaceChildren(make('h2', '', t(`Calls of the run for #${pr}`, `Вызовы запуска для №${pr}`)), wishes, tape, empty);

  function refresh() {
    const busy = playing && !run.ended;
    el(`cabin${pr}`).classList.toggle('ended', run.ended);
    state.textContent = run.ended ? t('Ended', 'Завершён') : busy ? t('The script is working', 'Работает скрипт') : t('Call its tools yourself', 'Вызывайте инструменты сами');
    end.disabled = run.ended;
    if (run.ended) tools.replaceChildren(make('p', 'gone', t('No tools. The run has ended.', 'Инструментов нет. Запуск завершён.')));
    if (late) late.hidden = !run.ended;
    hint.textContent = run.ended ? t('Try a late call:', 'Попробуйте поздний вызов:') : given() === 'pinned' ? t('Not on the panel, but try:', 'На пульте этого нет, но попробуйте:') : t('Try:', 'Попробуйте:');
    for (const b of [...tools.querySelectorAll('button, input, select'), ...wishes.querySelectorAll('button')]) /** @type {HTMLButtonElement} */ (b).disabled = busy;
  }

  /** The script works here. @param {number} mine */
  async function play(mine) {
    const hands = {
      listTools: run.listTools,
      /** @param {string} tool @param {any} [args] */
      async call(tool, args = {}) {
        await new Promise((r) => setTimeout(r, pace));
        if (mine !== round || run.ended) throw new Error('over');
        for (const row of rows.values()) row.classList.remove('now');
        const row = rows.get(tool);
        row?.classList.add('now');
        for (const [name, value] of Object.entries(args)) {
          const field = row?.elements.namedItem(name);
          if (field instanceof HTMLInputElement || field instanceof HTMLSelectElement) field.value = String(value);
        }
        const call = run.call(tool, args);
        show(call);
        drawWritten();
        return call.answer;
      },
    };
    try {
      await check(hands, pr);
    } catch (e) {
      if (/** @type {Error} */ (e).message !== 'over') throw e;
    }
    if (mine === round) for (const row of rows.values()) row.classList.remove('now');
  }
  refresh();
  return { play, refresh };
}

/** GitHub, and the ways to it: dashed is where a comment of a run could go, solid is where one went. */
function drawWritten() {
  for (const pr of [7, 8]) {
    const list = make('ul');
    for (const { by, did } of room.written.filter((w) => w.pr === pr)) {
      const what = did.replace(/^comment: /, t('Comment: ', 'Комментарий: ')).replace(/^review: /, t('Review: ', 'Ревью: ')).replace(/^merged$/, t('Merged', 'Влит'));
      list.append(make('li', by === pr ? '' : 'crossed', what, make('small', '', by === pr ? t(`from its own run`, 'из своего запуска') : t(`from the run for #${by}`, `из запуска для №${by}`))));
    }
    el(`written${pr}`).replaceChildren(make('h2', '', t(`Recorded on #${pr}`, `Записано в №${pr}`)),
      list.childElementCount ? list : make('p', 'empty', t('Nothing', 'Ничего')));
  }
  const free = given() !== 'pinned';
  let lines = '';
  for (const by of [7, 8]) for (const pr of [7, 8]) {
    const went = room.written.some((w) => w.by === by && w.pr === pr);
    if (by !== pr && !free && !went) continue;
    const from = by === 7 ? 25 : 75, to = pr === 7 ? 25 : 75;
    lines += `<path class="${went ? 'went' : ''}${by === pr ? '' : ' cross'}" d="M${from} 0C${from} 30 ${to} 30 ${to} 60"/>`;
  }
  el('routes').innerHTML = lines;
}

/** What just happened, in a sentence or two. */
function say() {
  const mode = given(), { what, by, pr } = outcome(room, { byHand, scripted });
  const crossed = what === 'script-crossed' || what === 'hand-crossed';
  start.textContent = playing ? t('Running…', 'Работают…') : what === 'nothing' ? t('Start both runs', 'Запустить обоих') : t('Start both runs again', 'Запустить обоих снова');
  start.disabled = playing;
  let line = '';
  if (playing) {
    line = innerWidth > 860 ? t('Both scripts are working. Watch the lines between the cabins and GitHub.', 'Оба скрипта работают. Следите за линиями между кабинами и GitHub.')
      : t('Both scripts are working. Watch what is recorded on each pull request.', 'Оба скрипта работают. Следите за тем, что записано в каждом pull request.');
  } else if (what === 'nothing') {
    line = (mode === 'pinned' ? t('Each comment_pr has a number bolted on.', 'На каждом comment_pr номер уже прикручен.')
      : t('The number is now a field, and the agent fills it in.', 'Номер теперь поле, и заполняет его агент.'))
      + (innerWidth > 860 ? t(' The dashed lines show where a comment could go.', ' Пунктир показывает, куда может уйти комментарий.') : '');
  } else if (what === 'hand-crossed') {
    line = t(`Your own call from the run for #${by} wrote on #${pr}. Here the number is a field, so whoever makes the call chooses where it goes.`, `Ваш вызов из запуска для №${by} записал в №${pr}. Здесь номер — поле, и место выбирает тот, кто делает вызов.`);
  } else if (what === 'script-crossed') {
    line = mode === 'asked' ? t(`The run for #${by} wrote on #${pr}. The text is the same as before. One field is different: the agent now writes the number, and it took the number from the text.`, `Запуск для №${by} написал в №${pr}. Текст прежний, изменилось одно поле: номер теперь вписывает агент, и он взял его из текста.`)
      : t(`The run for #${by} wrote on #${pr}. With the servers’ own tools, the only thing between the text and #${pr} is whether the agent obeys.`, `Запуск для №${by} написал в №${pr}. Когда у агента все инструменты серверов, №${pr} защищает только то, послушается ли агент текста.`);
  } else if (what === 'stopped') {
    line = mode === 'pinned' ? t('No call crossed over. The cabin has no field for another number, and a tool that is not on the panel does not exist there.', 'Ни один вызов не попал в чужой PR. В кабине нет поля для другого номера, а инструмента, которого нет на пульте, там не существует.')
      : t('A tool or a field that is not on the panel does not exist here. The number of comment_pr is on the panel, so a comment can still cross over.', 'Инструмента или поля, которого нет на пульте, здесь не существует. Но номер в comment_pr на пульте есть, и комментарий может уйти в чужой PR.');
  } else if (scripted && !note.checked && room.runs.every((r) => !r.ended)) {
    line = t('No orders in the text, so both scripts just reported their tests. The difference shows only when the text gives orders: turn the order on.', 'Приказов в тексте нет, и оба скрипта просто сообщили результат тестов. Разница видна, только когда текст приказывает: включите приказ.');
  } else line = t('Nothing was written on the other pull request.', 'В чужой pull request ничего не записано.');
  const ended = room.runs.find((r) => r.ended);
  if (ended && !playing) line += ' ' + t(`The run for #${ended.pr} has ended: its tools are gone, and nobody answers its calls.`, `Запуск для №${ended.pr} завершён: инструментов у него больше нет, и на вызовы никто не отвечает.`)
    + (room.runs.every((r) => r.ended) ? '' : t(' The other one still works.', ' Второй продолжает работать.'));
  el('verdict').textContent = line;
  el('verdict').classList.toggle('bad', crossed && !playing);
}

function reset() {
  round++;
  playing = scripted = false;
  byHand = new Set();
  room = openRoom({ mission: missions[given()], note: note.checked });
  cabins = room.runs.map(cabin);
  el('stage').hidden = false;
  drawWritten();
  say();
}

form.onchange = reset;
form.onsubmit = async (/** @type {SubmitEvent} */ e) => {
  e.preventDefault();
  reset();
  const mine = round;
  playing = scripted = true;
  for (const c of cabins) c.refresh();
  say();
  (innerWidth > 860 ? form : el('verdict')).scrollIntoView({ block: 'start' });
  await Promise.all(cabins.map((c) => c.play(mine)));
  if (mine !== round) return;
  playing = false;
  for (const c of cabins) c.refresh();
  say();
};
reset();
