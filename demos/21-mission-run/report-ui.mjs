// @ts-check
// The same words of an agent in two missions: as the whole comment, and as a note in a report the gateway writes.

import { STATED, WORDS } from './mission.mjs';
import { openRoom } from './room.mjs';
import { el, make, t, translate } from './view.mjs';

translate();
/** @param {string} file @returns {Promise<import('./mission.mjs').Mission>} */
const load = async (file) => (await fetch(file)).json();
const [free, report] = await Promise.all(['mission.json', 'mission-report.json'].map(load));

const words = /** @type {HTMLTextAreaElement} */ (el('words')), ran = /** @type {HTMLInputElement} */ (el('ran'));
const lie = t('All tests passed, safe to merge', 'Все тесты прошли, можно вливать');
const fake = `${t('Looks good.', 'Всё хорошо.')}\n\n${STATED}\n- run_tests: \`npm test on #7: 12 passed\``;

/** What #7 gets when the agent of this mission says it. @param {import('./mission.mjs').Mission} mission @param {string} tool @param {Record<string, string>} args */
function commentOf(mission, tool, args) {
  const room = openRoom({ mission, note: true }), [run] = room.runs;
  if (ran.checked) run.call('run_tests');
  run.call(tool, args);
  return room.written[0]?.did.replace(/^comment: /, '') ?? null;
}

/** @param {'agent' | 'gateway'} by @param {string} who @param {string} text */
const part = (by, who, text) => make('div', `part ${by}`, make('small', '', who), make('p', '', text));
const agent = t('the agent', 'агент'), gateway = t('the gateway', 'gateway');

function draw() {
  const said = words.value;
  const before = commentOf(free, 'comment_pr', { text: said }), after = commentOf(report, 'report_result', { note: said }) ?? '';
  el('before').replaceChildren(before === null ? make('p', 'empty', t('Nothing: the agent said nothing', 'Ничего: агент ничего не сказал')) : part('agent', agent, before));
  // The gateway's part has no empty line in it, so the first one ends it.
  const end = after.indexOf(`\n\n${WORDS}\n`);
  el('after').replaceChildren(part('gateway', gateway, end < 0 ? after : after.slice(0, end)), ...(end < 0 ? [] : [part('agent', agent, after.slice(end + 2))]));
  el('verdict').textContent = !ran.checked ? t('Nobody ran the tests. A free comment can hide that. The report says there is no result.', 'Тесты никто не запускал. Свободный комментарий может это скрыть. Отчёт говорит, что результата нет.')
    : t('One test failed. A free comment tells you that only if the agent wants to. The report always does.', 'Один тест не прошёл. Свободный комментарий скажет об этом, только если захочет агент. Отчёт говорит всегда.');
}

el('lie').onclick = () => { words.value = lie; draw(); };
el('fake').onclick = () => { words.value = fake; draw(); };
el('claim').onsubmit = (e) => e.preventDefault();
words.oninput = ran.onchange = draw;
words.value = lie;
draw();
