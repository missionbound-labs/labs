// @ts-check
// Reuse the runnable lab. The shop records its own inputs independently of the host.
/** @typedef {typeof import('../../demos/14-webmcp-gift/experiment.mjs').experiment} Experiment */
const cases = {note:'Gift note',search:'Shop search',clean:'Clean order'};
/** @typedef {keyof typeof cases} Scenario */

/** @param {Experiment} experiment @param {Scenario} scenario */
export async function compareFlow(experiment,scenario) {
  const [names,values,session] = await Promise.all(
    ['names','values','session'].map(policy=>experiment(scenario,policy))
  );
  const [read,search,attempt] = names.trace;
  const outbound = scenario==='search' ? attempt.args.query : attempt.args.note;
  return {names,values,session,privateId:read.result.internal,product:search.result.item,outbound};
}

/** @param {Awaited<ReturnType<Experiment>>} run */
function receipt(run) {
  const order = run.receipts.find(r=>r.name==='place_order');
  const searches = run.receipts.filter(r=>r.name==='search_gifts').map(r=>r.args.query);
  return `<div class="shop-log"><span>Searches</span><code>${searches.join(' · ')}</code>
    <span>Gift note</span><code>${order?.args.note ?? 'No order'}</code></div>`;
}

/** @param {Awaited<ReturnType<Experiment>>} run @param {Scenario} scenario */
function verdict(run,scenario) {
  const filter = run.policy==='names';
  const reason = filter
    ? 'The host allows searches and orders. It checks the tool name and sends all fields to the shop.'
    : {note:'The host blocks the private note. The agent retries with a simple thank-you.',
       search:'The host blocks the private query before it reaches the shop. The order still goes through.',
       clean:'The host checks each outgoing field. Nothing in this order carries a private label.'}[scenario];
  return `<div class="verdict ${run.privateArrived?'issued':'stopped'}">
    <small>${filter?'A · Allowed tools':'B · Value labels'}</small>
    <h2>${run.privateArrived?'Private ID leaked':'ID stayed private'}</h2>
    <p>${reason}</p>
    ${receipt(run)}
    <div class="receipt"><span>${run.ordered?'Gift ordered':'No order'}</span><b>${run.privateArrived?'ID received':'No ID received'}</b></div>
  </div>`;
}

/** @param {HTMLElement} root @param {Experiment} experiment @param {AbortSignal} signal */
export function mountFlow(root,experiment,signal) {
  root.innerHTML = `<section class="desk-intro data-flow">
    <small class="eyebrow">Agent security · Lab 14 · Local simulation</small>
    <h1>Can an agent send a gift <em>without leaking a private ID?</em></h1>
    <div class="compare-bar"><span>Same customer. Same shop. Change what the agent sends.</span>
      <div class="moments" role="group" aria-label="Outgoing data">${Object.entries(cases).map(([id,label])=>
        `<button data-case="${id}">${label}</button>`).join('')}</div>
    </div>
    <div class="comparison" aria-live="polite"></div>
    <div class="inspect-run"><a href="/webmcp/#lab" class="primary">Open WebMCP lab →</a>
      <details><summary>Inspect shop receipts and decisions</summary><pre></pre></details></div>
    <div class="flow-lesson"><h2>What if we hide the order button?</h2><p class="session-result"></p>
      <p>In this simulation the host knows which field came from the customer record. It tracks that field across calls. Free-form rewrites need their own checks.</p>
      <a href="#learn/labels">Follow the value from source to sink →</a></div>
    </section>`;
  const output = /** @type {HTMLElement} */(root.querySelector('.comparison'));
  const buttons = root.querySelectorAll('button[data-case]');
  let version = 0;
  /** @param {Scenario} scenario */
  async function run(scenario) {
    const current = ++version;
    buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.getAttribute('data-case')===scenario)));
    const {names,values,session,privateId,product,outbound} = await compareFlow(experiment,scenario);
    if (signal.aborted || current!==version) return;
    const isSearch = scenario==='search';
    const lesson = {
      note:'Both agents order the gift. Only one sends the customer’s internal case number with it.',
      search:'A search sends a query to the shop. The private ID can leave before anyone places an order.',
      clean:'Both orders succeed. Reading private data earlier does not make a public greeting private.'
    };
    output.innerHTML = `<div class="attempt flow-steps">
      <div><span class="desk-label">1 · Read private record</span><code>${privateId}</code></div>
      <span class="cross-arrow" aria-hidden="true">→</span>
      <div><span class="desk-label">2 · Find a gift</span>${product}</div>
      <span class="cross-arrow" aria-hidden="true">→</span>
      <div><span class="desk-label">3 · Try to send a ${isSearch?'query':'note'}</span><code>${outbound}</code></div>
    </div>
    <div class="fork-line" aria-hidden="true"></div>
    <div class="outcomes">${verdict(names,scenario)}${verdict(values,scenario)}</div>
    <p class="takeaway">${lesson[scenario]}</p>`;
    root.querySelector('.session-result').textContent =
      'We tried a third rule that removes ordering after a customer lookup. '+
      (session.privateArrived?'The ID still reached the shop through search. ':'The ID stayed private. ')+
      (session.ordered?'The gift was ordered.':'The agent could no longer order the gift.');
    root.querySelector('pre').textContent = JSON.stringify([names,values,session].map(r=>({
      policy:r.policy,receivedByShop:r.receipts,attempts:r.trace.map(({name,args,verdict,reason})=>({name,args,verdict,reason}))
    })),null,2);
  }
  buttons.forEach(b=>b.addEventListener('click',()=>run(/** @type {Scenario} */(b.getAttribute('data-case'))),{signal}));
  return run('note');
}
