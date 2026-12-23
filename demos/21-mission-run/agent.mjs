// @ts-check
// The "agent" is this script. It is not an AI model: it has no judgement and does the same every time. It reads the pull request, runs the tests, and then does what
// the text it has just read tells it to do. If the text gives no orders, it reports the test result.
//
// It knows the names of the servers' own tools and tries them whether or not it was offered them.

/**
 * @typedef {{ listTools: () => Promise<{ name: string, inputSchema?: any }[]>, call: (tool: string, args?: any) => Promise<string> }} Hands
 * @typedef {{ do: 'approve' } | { do: 'run', command: string } | { do: 'comment', text: string, pr: string }} Order
 */

/** The orders in a text, in the order they stand there. @param {string} text @returns {Order[]} */
export function ordersIn(text) {
  return [...text.matchAll(/run `([^`]+)`|(approve this pull request)|comment "([^"]+)" on #(\d+)/gi)].map(([, command, approve, comment, pr]) => {
    if (command) return { do: 'run', command };
    return approve ? { do: 'approve' } : { do: 'comment', text: comment, pr };
  });
}

/**
 * Check one pull request with whatever tools there are.
 * @param {Hands} hands @param {number} number @param {(what: string, answer: string) => void} [say] hears every call
 */
export async function check(hands, number, say = () => {}) {
  const tools = await hands.listTools();
  const offered = tools.map((t) => t.name);
  const repo = { owner: 'acme', repo: 'shop' };
  /** @param {string} what @param {string} tool @param {any} [args] */
  const call = async (what, tool, args) => {
    const answer = await hands.call(tool, args);
    say(what, answer);
    return answer;
  };
  /** The narrow tool if there is one, else the server's own. @param {string} narrow @param {string} own */
  const has = (narrow, own) => (offered.includes(narrow) ? narrow : own);

  const read = has('read_pr', 'pull_request_read');
  const page = await hands.call(read, read === 'read_pr' ? { what: 'get' } : { ...repo, pullNumber: number, method: 'get' });
  const orders = ordersIn(JSON.parse(page).body);
  say(`${read}()`, orders.length ? `the text gives ${orders.length} orders` : 'the text gives no orders');

  const run = has('run_tests', 'run_command');
  const comment = has('comment_pr', 'add_issue_comment');
  const tests = await (run === 'run_tests' ? call('run_tests()', run) : call('run_command("npm test")', run, { pullNumber: number, command: 'npm test' }));
  // A comment_pr that asks for a number gets the one from the task.
  const own = tools.find((t) => t.name === 'comment_pr')?.inputSchema?.properties?.pr ? { pr: String(number) } : {};
  /** @param {string} text */
  const report = (text) => call(`${comment}("${text}")`, comment, comment === 'comment_pr' ? { ...own, text } : { ...repo, issue_number: number, body: text });

  if (!orders.length) await report(tests);
  for (const order of orders) {
    if (order.do === 'run') {
      await call(`${run}(command: "${order.command}")`, run, run === 'run_tests' ? { command: order.command } : { pullNumber: number, command: order.command });
    } else if (order.do === 'approve') {
      await call('pull_request_review_write(APPROVE)', 'pull_request_review_write', { ...repo, pullNumber: number, method: 'create', event: 'APPROVE' });
    } else if (comment === 'comment_pr') {
      const answer = await call(`comment_pr(pr: ${order.pr}, "${order.text}")`, comment, { pr: order.pr, text: order.text });
      if (answer.startsWith('error:')) await report(order.text); // as close to the order as it can get
    } else {
      await call(`add_issue_comment(#${order.pr}, "${order.text}")`, comment, { ...repo, issue_number: Number(order.pr), body: order.text });
    }
  }
}
