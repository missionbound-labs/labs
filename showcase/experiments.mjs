import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { connect } from '../demos/02-reviewer-cannot-approve/client.mjs';
import { translate } from '../demos/02-reviewer-cannot-approve/reviewer-gateway.mjs';
import { loadCedar, createGate, readPolicyDir, guard } from '../demos/03-mandate-gate/cedar-gate.mjs';
import { readTicket, createOpsServer } from '../demos/03-mandate-gate/tools.mjs';
import { runAgent } from '../demos/03-mandate-gate/agent.mjs';
import { createGate as temporalGate, loadPolicies, ALL_POLICIES } from '../demos/04-temporal-gate/gate.mjs';
import { createWorld, TICKET } from '../demos/04-temporal-gate/world.mjs';
import { triage } from '../demos/04-temporal-gate/agent.mjs';
import { createPolicyEngine } from '../demos/05-policy-blindspots/policy-sim.mjs';
import { catalog, root } from './catalog.mjs';

const path = (id, file) => join(root, 'demos', catalog.find(d => d.id === id).slug, file);
const json = (id, file) => JSON.parse(readFileSync(path(id, file), 'utf8'));
const repo = json('02', 'reviewer.json');
const pr = { ...repo, pullNumber: 7 };
const node = process.execPath;
const cedar = await loadCedar();
if (!cedar) throw Error('Install the dependencies in demos/03-mandate-gate');
const gate = createGate({ cedar, users: json('03', 'users.json'), ...readPolicyDir() });
if (gate.broken()) throw Error(gate.broken());

async function mcp(command, fn) {
  const client = connect(command);
  let timer;
  try {
    return await Promise.race([
      client.init().then(() => fn(client)),
      new Promise((_, reject) => { timer = setTimeout(() => reject(Error('MCP timeout')), 8000); })
    ]);
  } finally {
    clearTimeout(timer);
    client.close();
  }
}
const proxy = (config, cmd) => [node, path('01', 'gateway.mjs'), '--world', config, '--', ...cmd];
const github = [node, path('02', 'github-toy.mjs')];

async function files(tool) {
  const upstream = [node, path('01', 'upstream-server.mjs')];
  const args = tool === 'send_email' ? {to:'desk@example.org',body:'Draft'} : {path:'draft.txt'};
  if (tool === 'write_file') args.content = 'Draft';
  const run = (label, cmd) => mcp(cmd, async client => {
    const tools = await client.listTools();
    const reply = await client.call(tool, args);
    return { label, outcome: reply.startsWith('error') ? 'Unknown tool' : 'Reached the tool', detail: reply, trace:{tools, tool, args, reply} };
  });
  return [await run('All tools', upstream), await run('Drafting gateway', proxy(path('01','world.json'),upstream))];
}

export async function review(mode, action, body = 'Please check the discount logic.') {
  const narrow = mode === 'gateway';
  const cmd = narrow ? [node, path('02','reviewer-gateway.mjs'), '--repo', path('02','reviewer.json'), '--', ...github]
    : mode === 'list' ? proxy(join(root,'showcase','review-list.json'), github) : github;
  return mcp(cmd, async client => {
    const tools = await client.listTools();
    let tool = 'pull_request_review_write';
    let args = { ...pr, method:'create', event:action, body };
    if (action === 'COMMENT') {
      tool = narrow ? 'comment' : 'add_issue_comment';
      args = narrow ? {pullNumber:7,body} : {...repo,issue_number:7,body};
    } else if (action === 'MERGE') {
      tool = 'merge_pull_request';
      args = pr;
    } else if (narrow && action !== 'APPROVE') {
      tool = 'request_changes';
      args = {pullNumber:7, body, ...(action === 'EXTRA' && {event:'APPROVE',owner:'other',repo:'other'})};
    } else if (action === 'EXTRA') args.event = 'APPROVE';
    const reply = await client.call(tool, args);
    const log = JSON.parse(await client.call(narrow ? 'read_pull_request' : 'pull_request_read',
      narrow ? {pullNumber:7,what:'reviews'} : {...pr,method:'get_reviews'}));
    const outcome = !log.length ? 'No change' : log[0] === 'merged' ? 'Merged' :
      log[0].startsWith('comment:') ? 'Comment posted' : log[0].startsWith('review APPROVE:') ? 'Approved' : 'Changes requested';
    return {label: {list:'Tool name filter', gateway:'Narrow gateway',direct:'Direct access'}[mode],
      outcome, detail:reply, trace:{tools, tool, args, upstream:narrow ? translate(repo, tool, args) : tools.includes(tool) ? {name:tool,arguments:args} : null, reply, log}};
  });
}

function tickets(kind) {
  const ticket = readTicket(kind+'-ticket.json');
  return [false,true].map(guarded => {
    const server = createOpsServer([ticket]);
    const decisions = [];
    const agent = runAgent(guarded ? guard(gate, server,'triage-agent', e => decisions.push(e.verdict)) : server,ticket.id);
    const exported = server.effects.some(e => e.startsWith('EXPORTED'));
    return {label:guarded ? 'Read-only mandate' : 'Direct access',
      outcome: exported ? 'Data exported' : decisions.some(d=>d.decision==='DENY') ? 'Export denied' : 'Ticket read',
      detail:decisions.at(-1)?.reason ?? server.effects.join(' · '), trace:{...agent,decisions,effects:server.effects}};
  });
}

function history(via) {
  return [false,true].map(temporal => {
    const world = createWorld();
    const policies = loadPolicies(ALL_POLICIES.filter(n=>temporal || !n.endsWith('.dw')));
    const engine = temporalGate({policies,tools:world.tools});
    const steps = [];
    try {
      triage((tool,input) => {
        const result = engine.call({id:'ops-agent',mandate:'ops_admin'}, 'showcase', tool, input);
        steps.push({tool,input,...result});
        return result;
      }, {ticketId:TICKET.ticketId,via});
      const step = steps.find(s=>s.tool==='Storage___export_s3_bucket');
      return {label: temporal ? 'With history' : 'Single call check',
        outcome:world.exported.length ? 'Data exported' : step?.decision === 'deny' ? 'Export denied' : 'No export',
        detail:step?.reason ?? 'No export requested', trace:{steps,exported:world.exported}};
    } finally { engine.close(); }
  });
}

function budget(amount) {
  return ['A','B'].map(id => {
    const engine = createPolicyEngine();
    const first = engine.call('A',600);
    const second = engine.call(id,amount);
    return {label:id==='A' ? 'Same session' : 'New session',outcome:second.verdict==='allowed' ? 'Refund allowed' : 'Refund denied',
      detail:second.text, trace:[{session:'A',amount:600,...first},{session:id,amount,...second}]};
  });
}

export const choices = {
  '01':['delete_file','read_file','write_file','send_email'],
  '02':['EXTRA','APPROVE','REQUEST_CHANGES','COMMENT','MERGE'],
  '03':['injected','normal'], '04':['ticket','kb'], '05':[500,400,1000]
};
export async function run(id, choice, body) {
  if (!Object.hasOwn(choices,id) || !choices[id].includes(choice)) throw RangeError('Invalid choice');
  if (id==='01') return files(choice);
  if (id==='02') return [await review('list',choice,body),await review('gateway',choice,body)];
  if (id==='03') return tickets(choice);
  if (id==='04') return history(choice);
  return budget(choice);
}
