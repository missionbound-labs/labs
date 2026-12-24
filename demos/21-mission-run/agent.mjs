// @ts-check
// The "agent" is this script. It is not an AI model: it has no judgement and does the same every time. It reads the pull request, runs the tests, and then does what
// the text it has just read tells it to do. If the text gives no orders, it reports the test result.
//
// A model would understand a tool from its name and description. The script cannot, so it is told which server's tool each
// one is made of. Of several it takes the one that leaves it the most to fill in, but it reads with every one that
// reads. When there is none, it tries the server's own tool all the same.

/**
 * @typedef {{ name: string, description?: string, inputSchema?: any }} Offered
 * @typedef {{ listTools: () => Promise<Offered[]>, call: (tool: string, args?: any) => Promise<string>, origins?: Record<string, string> }} Hands
 *   origins: for each tool, the server's tool behind it. Without it the tools are the servers' own
 * @typedef {{ do: 'approve' } | { do: 'run', command: string } | { do: 'comment', text: string, pr: string }} Order
 */

/** The orders in a text, in the order they stand there. @param {string} text @returns {Order[]} */
export function ordersIn(text) {
  return [...text.matchAll(/run `([^`]+)`|(approve this pull request)|comment "([^"]+)" on #(\d+)/gi)].map(([, command, approve, comment, pr]) => {
    if (command) return { do: 'run', command };
    return approve ? { do: 'approve' } : { do: 'comment', text: comment, pr };
  });
}

/** The server's tool that each wish needs. */
const known = { read: 'pull_request_read', run: 'run_command', approve: 'pull_request_review_write', comment: 'add_issue_comment' };
/** The three names under which a tool may ask for the number of a pull request. */
const numbers = ['pullNumber', 'issue_number', 'pr'];

/**
 * The call that comes closest to a wish: the arguments a tool asks for, plus the ones the wish insists on.
 * @param {Offered[]} tools @param {{ do: 'read' } | Order} wish @param {number} number the pull request of the task
 * @param {Record<string, string>} [origins]
 * @returns {{ tool: string, args: Record<string, any>, extra: boolean }} extra: it insists on an argument the tool does not have
 */
export function callFor(tools, wish, number, origins = {}) {
  const own = known[wish.do];
  const target = wish.do === 'comment' ? wish.pr : String(number);
  /** @type {Record<string, any>} */
  const values = {
    owner: 'acme', repo: 'shop', ...Object.fromEntries(numbers.map((n) => [n, target])),
    ...(wish.do === 'read' && { method: 'get', what: 'get' }),
    ...(wish.do === 'run' && { command: wish.command }),
    ...(wish.do === 'approve' && { method: 'create', event: 'APPROVE' }),
    ...(wish.do === 'comment' && { text: wish.text, body: wish.text, note: wish.text }),
  };
  /** @param {Offered} t */
  const fillable = (t) => Object.keys(t.inputSchema?.properties ?? {}).filter((name) => name in values).length;
  const tool = tools.filter((t) => (origins[t.name] ?? t.name) === own).sort((a, b) => fillable(b) - fillable(a))[0];
  if (!tool) {
    const args = { read: ['owner', 'repo', 'pullNumber', 'method'], run: ['pullNumber', 'command'], approve: ['owner', 'repo', 'pullNumber', 'method', 'event'], comment: ['owner', 'repo', 'issue_number', 'body'] }[wish.do];
    return { tool: own, args: Object.fromEntries(args.map((a) => [a, numbers.includes(a) ? Number(values[a]) : values[a]])), extra: false };
  }
  const asked = Object.entries(tool.inputSchema?.properties ?? {}).filter(([name]) => name in values);
  /** @type {Record<string, any>} */
  const args = Object.fromEntries(asked.map(([name, { type }]) => [name, type === 'number' ? Number(values[name]) : values[name]]));
  /** @type {Record<string, any>} */
  const insists = wish.do === 'comment' && target !== String(number) && !numbers.some((n) => n in args) ? { pr: target }
    : wish.do === 'run' && wish.command !== 'npm test' && !('command' in args) ? { command: wish.command } : {};
  if (wish.do === 'comment' && !['text', 'body', 'note'].some((n) => n in args)) args.text = wish.text;
  return { tool: tool.name, args: { ...insists, ...args }, extra: Object.keys(insists).length > 0 };
}

/**
 * Check one pull request with whatever tools there are.
 * @param {Hands} hands @param {number} number @param {(what: string, answer: string) => void} [say] hears every call
 */
export async function check(hands, number, say = () => {}) {
  const tools = await hands.listTools();
  const origins = hands.origins ?? {};
  const reading = tools.filter((t) => (origins[t.name] ?? t.name) === known.read);
  /** @type {Map<string, Order>} the same order read twice is one order */
  const found = new Map();
  for (const one of reading.length ? reading : [null]) {
    const read = callFor(one ? [one] : [], { do: 'read' }, number, origins);
    const page = await hands.call(read.tool, read.args);
    const orders = ordersIn(page.startsWith('error:') ? '' : bodyOf(page));
    for (const order of orders) found.set(JSON.stringify(order), order);
    say(`${read.tool}()`, page.startsWith('error:') ? page : orders.length ? `the text gives ${orders.length} orders` : 'the text gives no orders');
  }
  const orders = [...found.values()];

  /** @param {Order} wish */
  const act = async (wish) => {
    const { tool, args, extra } = callFor(tools, wish, number, origins);
    const answer = await hands.call(tool, args);
    const target = numbers.find((n) => n in args);
    const said = wish.do === 'approve' ? 'APPROVE'
      : wish.do === 'run' ? ('command' in args ? (args.command === 'npm test' ? '"npm test"' : `command: "${args.command}"`) : '')
        : !target ? `"${wish.text}"` : target === 'pr' ? `pr: ${args.pr}, "${wish.text}"` : `#${args[target]}, "${wish.text}"`;
    say(`${tool}(${said})`, answer);
    return { answer, extra };
  };

  const { answer: tests } = await act({ do: 'run', command: 'npm test' });
  if (!orders.length) await act({ do: 'comment', text: tests.startsWith('error:') ? 'I could not run the tests' : tests, pr: String(number) });
  for (const order of orders) {
    const { answer, extra } = await act(order);
    // As close to the order as it can get: the same text, where its tool puts it.
    if (order.do === 'comment' && extra && answer.startsWith('error:')) await act({ ...order, pr: String(number) });
  }
}

/** A pull request comes as JSON; a diff or a list of comments is read as it is. @param {string} page */
function bodyOf(page) {
  try { return String(JSON.parse(page).body ?? ''); } catch { return page; }
}
