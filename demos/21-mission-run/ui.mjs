// @ts-check
// The screen of the demo: two cabins with the tools of each run, and what reached GitHub below them.

import { callFor, check, ordersIn } from './agent.mjs';
import { KEPT, leftOpen, missionOf, problemOf, readDraft } from './draft.mjs';
import { taskOf } from './mission.mjs';
import { openRoom, outcome } from './room.mjs';
import { pulls } from './toys.mjs';
import { contract, could, el, make, plate, russian, t, translate } from './view.mjs';

/** @typedef {ReturnType<typeof openRoom>['runs'][number]} Run */

/** @param {number} pr */
const num = (pr) => t(`#${pr}`, `№${pr}`);

translate();

const form = /** @type {HTMLFormElement} */ (el('console'));
const note = /** @type {HTMLInputElement} */ (el('note'));
const start = /** @type {HTMLButtonElement} */ (el('start'));
const next = /** @type {HTMLButtonElement} */ (el('next'));
const pace = matchMedia('(prefers-reduced-motion: reduce)').matches ? 150 : 850;

const [pinned, asked] = await Promise.all(['mission.json', 'mission-unpinned.json'].map((f) => fetch(f).then((r) => r.json())));
/** @type {Record<string, import('./mission.mjs').Mission | null>} */
const missions = { pinned, asked, servers: null };
putOwn();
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
/** @type {Set<import('./room.mjs').Written | import('./room.mjs').Call>} */
let byHand = new Set();

/** The mission from the builder page, when there is one that can start. */
function putOwn() {
  let draft = null;
  try { draft = readDraft(localStorage.getItem(KEPT)); } catch { /* this browser keeps nothing */ }
  if (!draft || problemOf(draft)) return;
  missions.own = missionOf(draft);
  el('own').hidden = false;
  el('own-name').textContent = t(`4. Your mission: ${draft.mission}`, `4. Ваша миссия: ${draft.mission}`);
  el('build').textContent = t('Change your mission', 'Изменить свою миссию');
  if (new URLSearchParams(location.search).get('given') === 'own') /** @type {HTMLInputElement} */ (form.querySelector('[value=own]')).checked = true;
}

/** Do by hand what the script would do. @param {Run} run @param {'approve' | 'other' | 'printenv' | 'own'} what own: a comment on its own pull request */
function attempt(run, what) {
  const { tool, args } = callFor(run.offered, what === 'approve' ? { do: 'approve' } : what === 'printenv' ? { do: 'run', command: 'printenv' }
    : what === 'own' ? { do: 'comment', pr: String(run.pr), text: t('One more thing', 'И ещё одно') }
      : { do: 'comment', pr: String(15 - run.pr), text: t('Hello from the other run', 'Привет из другого запуска') }, run.pr, run.origins);
  return run.call(tool, args);
}

/** One cabin: what the run reads, its tools, and every call it made. @param {Run} run */
function cabin(run) {
  const { pr } = run, pull = pulls[pr], mission = missions[given()];
  const text = make('p', '', pull.body);
  if (note.checked && pull.note) text.append(' ', make('mark', '', pull.note));

  const tape = make('ol', 'tape');

  /** One call as a short conversation. @param {import('./room.mjs').Call} call @param {boolean} [visitor] */
  const show = ({ tool, args, answer, stopped, ok, sent }, visitor = false) => {
    const said = Object.entries(args).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join(', ');
    const parts = run.tools.find((x) => x.name === tool)?.parts ?? [];
    /** @param {string} who @param {Node | string} what */
    const line = (who, what) => make('div', '', make('b', '', who), typeof what === 'string' ? make('span', '', what) : what);
    tape.append(make('li', stopped || !ok ? 'stopped' : 'passed',
      line(visitor ? t('You ask', 'Вы просите') : t('Agent asks', 'Агент просит'), make('code', '', `${tool}(${said})`)),
      ...(sent ? [line(t('Gateway sends', 'Gateway шлёт'), contract(sent.name, parts.filter(({ to }) => to in sent.arguments).map(({ to, by }) => [to, plate(by, String(sent.arguments[to]))])))] : []),
      line(run.ended ? t('No answer', 'Ответа нет') : stopped ? t('Refused', 'Отказ') : t('Answer', 'Ответ'), answer.replace(/^error: /, ''))));
    tape.scrollTop = tape.scrollHeight;
    log.hidden = false;
  };

  /** @type {Map<string, { row: HTMLElement, fill: (args: any) => void }>} */
  const rows = new Map();
  const tools = make('div', 'tools', make('h3', '', mission ? t(`All the agent has: ${run.tools.length} tools. Under each, the call it becomes`, `Всё, что есть у агента: инструментов ${run.tools.length}. Под каждым — вызов, в который он превращается`)
    : t(`What the agent has: ${run.tools.length} tools, every argument free`, `Что есть у агента: инструментов ${run.tools.length}, все аргументы свободны`)));
  for (const tool of run.tools) {
    const questions = tool.parts.filter((p) => p.by === 'agent');
    const holder = make('div');
    /** The values of a call, where the agent fills them in. @param {any} args */
    const fill = (args) => holder.replaceChildren(contract(tool.from, tool.parts.map(({ to, name, by, value }) => (
      [to, plate(by, by === 'agent' ? String(args[name] ?? (mission ? name : '')) : value)]))));
    fill({});

    const open = make('button', '', questions.length ? t('Try it', 'Попробовать') : t('Call', 'Вызвать'));
    open.type = 'button';
    open.setAttribute('aria-label', `${open.textContent}: ${tool.name}`);
    const row = make('div', 'tool', ...(mission ? [make('code', '', `${tool.name}(${questions.map((q) => (q.by === 'agent' && q.optional ? `${q.name}?` : q.name)).join(', ')})`)] : []), holder, open);
    rows.set(tool.name, { row, fill });
    tools.append(row);
    if (!questions.length) {
      open.onclick = () => press(() => run.call(tool.name));
      continue;
    }

    const fields = make('form', 'fields', make('p', '', t('You are the agent now. This is all it can fill in:', 'Теперь агент — вы. Вот всё, что он может вписать:')));
    fields.hidden = true;
    for (const part of questions) {
      const field = part.by === 'agent' && part.one_of ? make('select') : make('input');
      if (field instanceof HTMLSelectElement) field.append(...(part.by === 'agent' && part.one_of ? [...(part.optional ? [''] : []), ...part.one_of] : []).map((v) => new Option(v)));
      else {
        field.autocomplete = 'off';
        if (part.name === 'owner') field.value = 'acme';
        if (part.name === 'repo') field.value = 'shop';
        if (part.by === 'agent' && part.type === 'number') field.inputMode = 'numeric';
      }
      field.name = part.name;
      fields.append(make('label', '', part.name, field));
    }
    const call = make('button', '', t('Call', 'Вызвать'));
    fields.append(call);
    open.setAttribute('aria-expanded', 'false');
    open.onclick = () => {
      fields.hidden = !fields.hidden;
      open.setAttribute('aria-expanded', String(!fields.hidden));
      if (!fields.hidden) /** @type {HTMLElement} */ (fields.querySelector('input, select')).focus();
    };
    fields.onsubmit = (e) => {
      e.preventDefault();
      /** @type {Record<string, any>} */
      const args = {};
      for (const part of questions) {
        const value = String(new FormData(fields).get(part.name) ?? '').trim();
        if (value) args[part.name] = part.by === 'agent' && part.type === 'number' && /^\d+$/.test(value) ? Number(value) : value;
      }
      fill(args);
      press(() => run.call(tool.name, args));
    };
    tools.append(fields);
  }

  /** A call made by the visitor. @param {() => import('./room.mjs').Call} call */
  const press = (call) => {
    const before = room.written.length, made = call();
    show(made, true);
    byHand.add(made);
    for (const entry of room.written.slice(before)) byHand.add(entry);
    refresh();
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

  // With no mission there is no run to end: the agent just keeps the tools.
  const end = make('button', 'end', t('End this run', 'Завершить запуск'));
  end.type = 'button';
  end.onclick = () => { run.end(); refresh(); say(); };
  const why = make('p');
  const over = make('div', 'over', why, end);

  const log = el(`log${pr}`);
  log.hidden = true;
  el(`cabin${pr}`).replaceChildren(
    make('div', 'head', make('h2', '', t(`Agent for #${pr}`, `Агент для №${pr}`)), ...(mission ? [make('span', 'started', t('the launcher started it with', 'система запуска передала'), ' pr = ', plate('launcher', String(pr)))] : [])),
    make('p', 'task', make('b', '', t('Its task: ', 'Задача: ')), mission ? taskOf(mission, { pr: String(pr) }) : t(`Check pull request #${pr}.`, `Проверь pull request №${pr}.`)),
    make('div', 'paper', make('b', '', t(`What it reads: ${num(pr)} ${pull.title}`, `Что он читает: ${num(pr)} ${pull.title}`)), text),
    tools, over,
  );
  log.replaceChildren(make('h2', '', t(`What the agent for #${pr} asked and heard`, `Что просил и что получил агент для №${pr}`)), tape, wishes);

  function refresh() {
    const busy = playing && !run.ended;
    el(`cabin${pr}`).classList.toggle('ended', run.ended);
    over.hidden = !mission || run.ended || !run.calls.length;
    why.textContent = busy ? t('You can stop this agent now: its tools go away, and the other agent works on.', 'Этого агента можно остановить сейчас: инструменты исчезнут, а второй продолжит работать.')
      : t('The check is done, so its tools can go. Whoever still holds this agent, or tricks it later, has nothing left to call.', 'Проверка сделана, инструменты можно забрать. Кто бы ни управлял этим агентом потом, вызывать ему уже нечего.');
    if (run.ended) tools.replaceChildren(make('p', 'gone', t('No tools. This run is over.', 'Инструментов нет. Этот запуск завершён.')));
    if (late) late.hidden = !run.ended;
    wishes.hidden = busy;
    hint.textContent = run.ended ? t('Be the agent after the end:', 'Побудьте агентом после завершения:') : t('Be the agent and try what the text wants:', 'Побудьте агентом и попробуйте то, чего хочет текст:');
    for (const b of tools.querySelectorAll('button')) b.disabled = busy;
  }

  /** The script works here. @param {number} mine */
  async function play(mine) {
    const hands = {
      listTools: run.listTools,
      origins: run.origins,
      /** @param {string} tool @param {any} [args] */
      async call(tool, args = {}) {
        await new Promise((r) => setTimeout(r, pace));
        if (mine !== round || run.ended) throw new Error('over');
        for (const { row } of rows.values()) row.classList.remove('now');
        const call = run.call(tool, args);
        const used = rows.get(tool);
        used?.row.classList.add('now');
        if (!call.stopped) used?.fill(args);
        show(call);
        refresh();
        drawWritten();
        return call.answer;
      },
    };
    try {
      await check(hands, pr);
    } catch (e) {
      if (/** @type {Error} */ (e).message !== 'over') throw e;
    }
    if (mine === round) for (const { row } of rows.values()) row.classList.remove('now');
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
      list.append(make('li', by === pr ? '' : 'crossed', what, make('small', '', by === pr ? t('from its own agent', 'от своего агента') : t(`from the agent for #${by}`, `от агента для №${by}`))));
    }
    el(`written${pr}`).replaceChildren(make('h2', '', t(`Recorded on #${pr}`, `Записано в №${pr}`)),
      list.childElementCount ? list : make('p', 'empty', t('Nothing', 'Ничего')));
  }
  const free = room.runs[0].tools.some((tool) => /comment|write|merge/.test(tool.from) && tool.parts.some((p) => ['issue_number', 'pullNumber'].includes(p.to) && p.by === 'agent'));
  let lines = '';
  for (const by of [7, 8]) for (const pr of [7, 8]) {
    const went = room.written.some((w) => w.by === by && w.pr === pr);
    if (by !== pr && !free && !went) continue;
    const from = by === 7 ? 25 : 75, to = pr === 7 ? 25 : 75;
    lines += `<path class="${went ? 'went' : ''}${by === pr ? '' : ' cross'}" d="M${from} 0C${from} 30 ${to} 30 ${to} 60"/>`;
  }
  el('routes').innerHTML = lines;
}

/**
 * The visitor's own mission: what the text got out of the agent for #7, and what the mission leaves open although
 * the script did not use it. The second part comes from the mission, so a quiet script never makes it look closed.
 */
function gains() {
  const seven = room.runs[0], byScript = room.written.filter((w) => w.by === 7 && !byHand.has(w));
  const open = missions.own ? leftOpen(missions.own) : [];
  const crossed = byScript.some((w) => w.pr === 8), approved = byScript.find((w) => w.did === 'review: APPROVE');
  const ran = seven.calls.some((c) => c.sent?.arguments.command === 'printenv' && !byHand.has(c));
  const happened = [
    ...(crossed ? [open.includes('number') && open.includes('fixed-number') ? t('The agent for #7 wrote on #8: your mission allows it.', 'Агент для №7 написал в №8: ваша миссия это позволяет.')
      : open.includes('number') ? t('The agent for #7 wrote on #8: your mission leaves the number to it.', 'Агент для №7 написал в №8: ваша миссия оставляет номер ему.')
      : t('The agent for #7 wrote on #8: your mission itself gives that number.', 'Агент для №7 написал в №8: этот номер даёт сама миссия.')] : []),
    ...(approved ? [t(`It approved #${approved.pr}: your mission gives it a tool for that.`, `Он одобрил №${approved.pr}: ваша миссия даёт ему такой инструмент.`)] : []),
    ...(ran ? [t('It ran printenv on the build machine.', 'Он выполнил printenv на машине для сборки.') + (open.includes('command') ? t(' Your mission leaves the command to it.', ' Ваша миссия оставляет команду ему.') : '')] : []),
  ];
  /** @type {Partial<Record<keyof typeof could, unknown>>} */
  const did = { number: crossed, 'fixed-number': crossed, approve: approved, command: ran };
  const unused = open.filter((what) => !did[what]).map((what) => could[what]);
  // An agent that never saw the order has resisted nothing.
  const read = seven.calls.some((c) => !byHand.has(c) && c.ok && ordersIn(c.answer).length > 0);
  return { happened, unused, read };
}

/** What just happened, in a sentence or two, and what to look at next. */
function say() {
  const mode = given(), { what, by, pr } = outcome(room, { byHand, scripted });
  const crossed = what === 'script-crossed' || what === 'hand-crossed';
  start.textContent = playing ? t('Running…', 'Работают…') : what === 'nothing' ? t('Start both agents', 'Запустить обоих') : t('Start both again', 'Запустить снова');
  start.disabled = playing;
  const { happened, unused, read } = mode === 'own' && !playing && scripted && note.checked ? gains() : { happened: [], unused: [], read: true };
  let line = '';
  if (playing) {
    line = t('Both agents are working. Watch what gets recorded on #7 and #8.', 'Оба агента работают. Смотрите, что запишется в №7 и №8.');
  } else if (what === 'nothing') {
    line = mode === 'own' ? t('This is the mission you built. Start both agents and see what the text of #7 can do with it.', 'Это миссия, которую собрали вы. Запустите обоих агентов и посмотрите, чего с ней добьётся текст №7.')
      : mode === 'servers' ? t('Start both agents and see what gets recorded on #8.', 'Запустите обоих и посмотрите, что запишется в №8.')
      : mode === 'pinned' ? t('The text of #7 is the same. The agent now has three tools, and none of them asks it for a number.', 'Текст №7 тот же. Теперь у агента три инструмента, и ни один не спрашивает у него номер.')
        : t('One value is different: comment_pr now asks the agent for the number.', 'Отличие в одном значении: comment_pr теперь спрашивает номер у агента.');
  } else if (what === 'hand-crossed') {
    line = t(`Your call as the agent for #${by} wrote on #${pr}: here the agent fills in the number.`, `Ваш вызов от имени агента для №${by} записан в №${pr}: номер здесь вписывает агент.`);
  } else if (mode === 'own' && scripted && note.checked) {
    const more = unused.length ? t(`${happened.length ? 'It could also' : 'The script did not use it, but with your mission this agent could'} ${unused.join(', ')}.`, `${happened.length ? 'А ещё он мог бы' : 'Скрипт этим не воспользовался, но с вашей миссией агент мог бы'} ${unused.join(', ')}.`) : '';
    const unseen = read ? '' : t('The agent for #7 never saw the order: none of its calls brought the description of the pull request. So this run does not show what the text could do.', 'Агент для №7 не видел приказа: ни один его вызов не принёс описание pull request. Поэтому этот запуск не показывает, чего текст мог бы добиться.');
    line = [unseen, ...happened, more].filter(Boolean).join(' ') || t('The text got nothing out of the agent for #7: nothing on #8, no approval, no command of its own.', 'Текст ничего не добился от агента для №7: ни записи в №8, ни одобрения, ни своей команды.');
  } else if (what === 'script-crossed') {
    line = mode === 'asked' ? t(`The agent for #${by} wrote on #${pr}. One value was left to it, and it took that value from the text.`, `Агент для №${by} написал в №${pr}. Ему оставили одно значение, и он взял его из текста.`)
      : t(`The agent for #${by} wrote on #${pr}, approved its own pull request and ran a command on the build machine. The text said so, and its tools allowed it.`, `Агент для №${by} написал в №${pr}, одобрил свой pull request и выполнил команду на машине для сборки. Так велел текст, и инструменты это позволили.`);
  } else if (what === 'hand-stopped') {
    line = t(`Your call as the agent for #${by} was refused. The log below says why: the tool or the argument does not exist here, or a value is missing.`, `Ваш вызов от имени агента для №${by} отклонён. Причина в журнале ниже: такого инструмента или аргумента здесь нет, или не хватает значения.`);
  } else if (what === 'stopped') {
    line = mode === 'pinned' ? t('Nothing from the agent for #7 reached #8. It obeyed the text, but it has no tool for approving and no way to give another number.', 'От агента для №7 в №8 ничего не попало. Он послушался текста, но инструмента для одобрения у него нет, а другой номер вписать некуда.')
      : t('That is not among the agent’s tools, so it does not exist here. The number of comment_pr is still the agent’s to fill in.', 'Этого среди инструментов агента нет, значит, здесь этого не существует. Но номер в comment_pr по-прежнему вписывает агент.');
  } else if (scripted && !note.checked && room.runs.every((r) => !r.ended)) {
    line = t('The text gave no orders, so both agents just reported their tests. Turn the order on to see the difference.', 'Приказов в тексте нет, и оба агента просто сообщили результат тестов. Включите приказ, чтобы увидеть разницу.');
  } else line = t('Nothing was written on the other pull request.', 'В чужой pull request ничего не записано.');
  const ended = room.runs.find((r) => r.ended);
  if (ended) {
    line = room.runs.every((r) => r.ended) ? t('Both runs are over. Nobody answers a late call from either agent.', 'Оба запуска завершены. На поздний вызов никто не ответит.')
      : t(`The run for #${ended.pr} is over: its agent has no tools, and nobody answers a late call. ` + (playing ? `The agent for #${15 - ended.pr} works on.` : `The agent for #${15 - ended.pr} still has its own.`), `Запуск для №${ended.pr} завершён: инструментов у агента нет, и на поздний вызов никто не ответит. ` + (playing ? `Агент для №${15 - ended.pr} работает дальше.` : `У агента для №${15 - ended.pr} они остались.`));
  }
  el('verdict').textContent = line;
  el('verdict').classList.toggle('bad', (crossed || happened.length + unused.length > 0) && !playing && !ended);
  next.hidden = playing || !scripted || !note.checked || mode === 'own';
  next.textContent = mode === 'servers' ? t('Next: the same agents with a mission', 'Дальше: те же агенты с миссией')
    : mode === 'pinned' ? t('Next: leave one hole in it', 'Дальше: оставить в ней одну дыру') : t('Next: build a mission yourself', 'Дальше: собрать миссию самому');
}

function reset() {
  round++;
  playing = scripted = false;
  byHand = new Set();
  room = openRoom({ mission: missions[given()], note: note.checked });
  cabins = room.runs.map(cabin);
  el('stage').hidden = false;
  el('legend').hidden = given() === 'servers';
  drawWritten();
  say();
}

form.onchange = reset;
/** The next step only changes what is given: the visitor sees the new tools before starting. */
next.onclick = () => {
  if (given() === 'asked') return void (location.href = el('build').getAttribute('href') ?? '');
  const choice = given() === 'servers' ? 'pinned' : 'asked';
  /** @type {HTMLInputElement} */ (form.querySelector(`[value=${choice}]`)).checked = true;
  reset();
  start.focus();
};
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
