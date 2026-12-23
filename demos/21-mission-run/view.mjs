// @ts-check
// What both pages share: the language, small pieces of the document, and a tool drawn as a function.

// English unless the address asks for Russian, whatever the language of the browser.
export const russian = new URLSearchParams(location.search).get('lang') === 'ru';
/** @param {string} en @param {string} ru */
export const t = (en, ru) => (russian ? ru : en);

/** What a mission that leaves this open lets an agent do. @type {Record<ReturnType<typeof import('./draft.mjs').leftOpen>[number], string>} */
export const could = {
  number: t('write on any pull request', 'написать в любой pull request'),
  'fixed-number': t('write on a pull request that is not its own', 'написать не в свой pull request'),
  approve: t('approve', 'одобрить pull request'),
  merge: t('merge', 'влить pull request'),
  command: t('run any command on the build machine', 'выполнить любую команду на машине для сборки'),
};

/** @param {string} id */
export const el = (id) => /** @type {HTMLElement} */ (document.getElementById(id));

/**
 * @template {keyof HTMLElementTagNameMap} K
 * @param {K} tag @param {string} [className] @param {...(Node | string)} children @returns {HTMLElementTagNameMap[K]}
 */
export function make(tag, className = '', ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

/** A value and, by its colour, who gave it. An empty one waits for the agent. @param {'agent' | 'mission' | 'launcher'} by @param {string} value */
export const plate = (by, value) => make('span', `plate ${by}`, value);

/**
 * A server's tool as a function: every argument by its real name, with its value.
 * @param {string} name @param {[string, Node | string][]} args
 */
export const contract = (name, args) => make('span', 'contract', make('span', '', `${name}(`),
  ...args.map(([to, value], i) => make('span', '', `${to}: `, value, i < args.length - 1 ? ',' : ')')));

/** The words that stand in the document itself, and the links that keep the language. */
export function translate() {
  if (!russian) return;
  document.documentElement.lang = 'ru';
  for (const node of document.querySelectorAll('[data-ru]')) node.textContent = node.getAttribute('data-ru');
  const other = el('language');
  other.textContent = 'English';
  other.lang = 'en';
  other.setAttribute('href', '?lang=en');
  for (const link of document.querySelectorAll('[data-href-ru]')) link.setAttribute('href', String(link.getAttribute('data-href-ru')));
}
