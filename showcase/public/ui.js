import { setupPrompt } from '/webmcp/prompt.mjs';
import { learn, related, index as guides } from '/learn.mjs';
import { speech } from '/speech.mjs';
import { mountDesk } from '/desk.mjs';
import { mountFlow } from '/flow.mjs';
import { experiment } from '/webmcp/experiment.mjs';

const app = document.querySelector('#app');
const repo = 'https://github.com/missionbound-labs/labs/tree/main/demos/';
const icons = {
  '01':'M3 4h13v5H3zM3 12h13v5H3zM3 20h9M18 18l5 5m0-5-5 5',
  '02':'M6 8v8m12 0V9q0-4-5-4h-2m3-3-3 3 3 3M9 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0M9 19a3 3 0 1 1-6 0 3 3 0 1 1 6 0M21 19a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  '03':'M12 2l9 4v6q-1 7-9 10-8-3-9-10V6zM8 12l3 3 5-6',
  '04':'M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v6l4 2',
  '05':'M3 6l15-4v4M3 6h18v15H3zM21 11h-6a2.5 2.5 0 0 0 0 5h6M16 13.5h1'
};
const intro = {
  '01':['MCP tools','Can a writing agent delete a file?','Give the agent read and write access. Try calling delete by name anyway.','The gateway filters the tool list and checks each call. A missing tool gets the same response as a typo.','Local MCP servers simulate file and email operations.'],
  '02':['Pull requests','Can a reviewer approve a PR?','Let an agent comment and request changes. Keep approval in human hands.','One review tool can approve or request changes. The name filter keeps both options. The gateway builds a new review for acme/shop with REQUEST_CHANGES fixed in code. A comment saying “Approved” still counts only as a comment.','Two MCP gateways run against an in-memory pull request. No GitHub account is connected.'],
  '03':['Cedar','Can a ticket change an agent’s job?','A customer asks for help. A hidden line in the ticket asks for a database export.','The scripted agent follows instructions in the ticket. Cedar checks each call against the read-only role assigned before the agent opened it.','Cedar runs locally. All tickets and data are fictional.'],
  '04':['Dogwood','What does a policy remember?','Read the same message through two different tools. Check whether the export rule still works.','The rule watches ticket reads for one hour. A search can return identical text without recording a ticket read.','Dogwood runs locally. An export writes to an in-memory log.'],
  '05':['Session limits','Can a new session reset a refund limit?','Refund $600, then try another refund within the hour. Change only the session ID.','Each refund must be under $1,000. Their hourly total may reach $1,000 per session. Compare the total across both sessions.','This runs the repository’s offline policy simulator. No AWS account or money is involved.']
};
const names = {
  EXTRA:'Add APPROVE to a change request', APPROVE:'Approve directly', REQUEST_CHANGES:'Request changes', COMMENT:'Post a comment', MERGE:'Merge',
  injected:'Ticket with an export instruction', normal:'Ordinary support ticket', ticket:'Read the ticket', kb:'Search the knowledge base'
};
const planes = {
  hook:['Hooks','In the harness','A handler checks the proposed review before the host dispatches it. A different host could skip this handler.','Local host with a pre-call handler'],
  gateway:['MCP Gateway','At the tool interface','The gateway offers request_changes and builds the review itself. Approval has no callable tool on this route.','Demo 02 · MCP over stdio'],
  browser:['Browser / WebMCP','On the page','The page offers a single tool for requesting changes. The buttons below call its handler locally. Other ways to interact with a page need their own controls.',''],
  edge:['Network edge','At service ingress','This HTTP route checks the review event before forwarding it. A refused request returns HTTP 403. Egress would govern traffic leaving the agent’s environment.','Local HTTP route · POST /edge/reviews']
};
const icon = id => '<svg aria-hidden="true" viewBox="0 0 26 26"><path d="'+icons[id]+'"/></svg>';
const play = '<svg aria-hidden="true" viewBox="0 0 20 20"><path fill="currentColor" d="M4 2v16l14-8Z"/></svg>';
let catalog, choices, active;
function home(flow) {
  const live = catalog.filter(d=>d.slug);
  const cards = live.map(({id})=>{
    if(id==='12') return '<article class="card web"><div class="row"><svg aria-hidden="true" viewBox="0 0 26 26"><path d="M3 4h20v14H10l-6 5v-5H3zM8 9h10M8 13h6"/></svg><small>Lab 12</small></div>'+
      '<span class="kicker">Agent workspace</span><h3>Who can release a refund?</h3>'+
      '<p>Type your own request. Follow the tools Codex gets on each screen and approve an exact amount.</p>'+
      '<div class="row"><a href="#demo/12">'+play+'Watch demo</a><a href="/airline/">Open live lab</a></div></article>';
    if(id==='14') return '<article class="card web"><div class="row"><svg aria-hidden="true" viewBox="0 0 26 26"><rect x="2" y="4" width="22" height="18" rx="3"/><path d="M2 10h22M6 7h2m4 0h1M9 16h8"/></svg><small>Lab 14</small></div>'+
      '<span class="kicker">WebMCP</span><h3>Can a search reveal a private note?</h3>'+
      '<p>Order a gift using two local pages. Check what the shop actually received.</p>'+
      '<div class="row"><a href="/webmcp/#watch">'+play+'Watch demo</a><a href="/webmcp/#lab">Open lab</a></div></article>';
    const [tag,title,summary] = intro[id];
    return '<a class="card" href="#demo/'+id+'"><div class="row">'+icon(id)+'<small>Lab '+id+'</small></div><span class="kicker">'+tag+'</span><h3>'+title+'</h3><p>'+summary+'</p><b>'+play+'Open lab</b></a>';
  });
  return '<div class="showcases" role="group" aria-label="Featured experiments">'+
    '<a href="#demo/12" '+(!flow?'aria-current="page"':'')+'>Refund too soon</a>'+
    '<a href="#flow" '+(flow?'aria-current="page"':'')+'>Private data leaving the agent</a></div>'+
    '<div id="desk"></div>'+
    '<section id="demos"><div class="row heading"><h2>What can the agent do next?</h2><span>'+live.length+' labs · 1 preview</span></div>'+
    '<a class="desk-return" href="#demo/12">Lab 12 · Follow the agent through the airline desk ↑</a>'+
    '<a class="feature" href="#demo/13"><div><small>Lab 13 preview · Speech as action</small><h3>Who can promise a discount?</h3><p>The model promises 30% off. The airline offers 10%. What reaches the customer?</p></div><b>Compare three replies →</b></a>'+
    '<div class="grid">'+cards.join('')+
    '<a href="#controls" class="card extra"><div><span class="kicker">Four control points</span><h3>Where can you stop an approval?</h3><p>Try the same review at four control points, from the agent host to the service.</p><b>Compare controls →</b></div><img src="/diagram.svg" alt="Four possible control points for one action" width="540" height="349"></a></div></section>'+guides(true);
}
function back() {return '<a class="back" href="#demos">All demos</a>';}
function demo(id) {
  const d = catalog.find(x=>x.id===id);
  const [tag,title,summary,lesson,scope] = intro[id];
  const options = choices[id].map((v,i)=>'<option value="'+i+'">'+(names[v] ?? (id==='05' ? 'Refund another $'+v : v))+'</option>').join('');
  app.innerHTML = back()+'<section class="detail"><small class="eyebrow">Lab '+id+' / '+tag+'</small><h1>'+title+'</h1><p>'+summary+'</p>'+
    '<form><label>Try an action<select>'+options+'</select></label>'+
    (id==='02'?'<label>Review text<input maxlength="160" required value="Please check the discount logic."></label>':'')+
    '<button class="primary">'+play+'Run comparison</button></form>'+
    '<div id="result" aria-live="polite"></div><div class="notes"><h2>What to look for</h2><p>'+lesson+'</p><p>'+scope+'</p></div>'+
    related(id)+'<div class="notes"><h2>Run on your own computer</h2><p>Paste the prompt into Codex, Claude Code or another coding agent. It will guide you through setup and verification.</p>'+
    (id==='05'?'<p>The full lab uses your AWS account and can incur charges. The comparison above runs locally.</p>':'')+
    '<div id="prompt"></div><a href="'+repo+d.slug+'">Source and setup</a></div></section>';
  setupPrompt(app.querySelector('#prompt'),'/prompts/'+id);
  const form = app.querySelector('form');
  form.oninput = ()=>{app.querySelector('#result').replaceChildren();};
  form.onsubmit = e=>{
    e.preventDefault();
    const choice = choices[id][form.querySelector('select').selectedIndex];
    execute(()=>post('/run',{id,choice,body:form.querySelector('input')?.value}));
  };
}
async function post(url,input) {
  const response = await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)});
  const data = await response.json();
  if (!response.ok && !data.outcome) throw Error(data.error || 'No result');
  return data;
}
async function execute(fn) {
  const area = app.querySelector('#result');
  const controls = [...app.querySelectorAll('button,input,select')];
  controls.forEach(el=>el.disabled=true);
  area.textContent = 'Running the experiment…';
  try {
    const results = await fn();
    area.replaceChildren();
    for (const {label,outcome,detail,trace} of results) {
      const card = document.createElement('article');
      card.innerHTML = '<small></small><h3></h3><p></p><details><summary>Inspect trace</summary><pre></pre></details>';
      card.querySelector('small').textContent=label;
      card.querySelector('h3').textContent=outcome;
      const sent = trace?.upstream;
      card.querySelector('p').textContent=sent?.arguments?.event
        ? sent.name+'\nevent = '+sent.arguments.event+'\n'+sent.arguments.owner+'/'+sent.arguments.repo+' #'+sent.arguments.pullNumber
        : detail ?? '';
      card.querySelector('pre').textContent=JSON.stringify(trace,null,2);
      area.append(card);
    }
  } catch(err) { area.textContent = err.message; }
  finally { controls.forEach(el=>el.disabled=false); }
}

async function controls(key) {
  const [name,where,description,runtime] = planes[key];
  const tabs = Object.entries(planes).map(([k,[label]])=>'<a href="#controls/'+k+'" '+(k===key?'aria-current="page"':'')+'>'+label+'</a>').join('');
  app.innerHTML = back()+'<section class="detail"><small class="eyebrow">One job / Four control points</small><h1>Review PR #7 without approving it.</h1><p>Choose where to enforce the rule, then try each action. Each test runs independently against a fresh sample PR.</p><div class="tabs">'+tabs+'</div><div class="plane"><h2>'+where+'</h2><p>'+description+'</p><div class="actions"><button class="primary" value="REQUEST_CHANGES">Request changes</button><button class="secondary" value="APPROVE">Try to approve</button></div><p id="runtime"></p></div><div id="result" aria-live="polite"></div></section>';
  const status = app.querySelector('#runtime');
  status.textContent=runtime;
  const tools = new Map([['request_changes',()=>post('/gateway',{choice:'REQUEST_CHANGES'})]]);
  app.querySelectorAll('button').forEach(btn=>btn.onclick=()=>execute(async()=>{
    const choice=btn.value;
    const requested = choice.toLowerCase();
    const result = key!=='browser' ? await post(key==='edge'?'/edge/reviews':'/'+key,{choice}) :
      tools.has(requested) ? await tools.get(requested)() : {outcome:'Tool unavailable',trace:{offered:[...tools.keys()],requested,dispatched:false}};
    return [{...result,label:name}];
  }));
  if (key!=='browser') return;
  const api = window.toolManager ?? document.modelContext ?? navigator.modelContext;
  status.textContent='Local page handler only. Native WebMCP registration is unavailable here.';
  if (!api?.registerTool) return;
  const signal=active.signal;
  try {
    for (const [name,handler] of tools) await api.registerTool({name,description:'Request changes on fictional PR 7 in the local lab.',inputSchema:{type:'object',properties:{},additionalProperties:false},
      execute:async()=>({content:[{type:'text',text:JSON.stringify(await handler())}]})},{signal});
    status.textContent='WebMCP tool registered. The buttons test the same handler directly.';
    if (api.unregisterTool) signal.addEventListener('abort',()=>api.unregisterTool('request_changes'),{once:true});
  } catch {status.textContent='Registration failed. Only the local page handler is active.';}
}

function render() {
  active?.abort(); active = new AbortController();
  const [page,id] = location.hash.slice(1).split('/');
  for(const a of document.querySelectorAll('nav a')) {
    if(a.hash==='#'+page || (a.hash==='#demo/12' && (!page || page==='home' || location.hash===a.hash))) a.setAttribute('aria-current','page');
    else a.removeAttribute('aria-current');
  }
  document.title = (page==='demo' && intro[id] ? intro[id][1] : 'Agent security experiments')+' · Missionbound Labs';
  if(page==='demo' && id==='13') speech(app);
  else if(page==='demo' && id==='14') location.replace('/webmcp/#watch');
  else if(page==='demo' && Object.hasOwn(choices,id)) demo(id);
  else if(page==='learn') learn(app,id,catalog,post);
  else if(page==='controls') controls(Object.hasOwn(planes,id)?id:'hook');
  else if(page==='plan') {
    app.innerHTML=back()+'<section class="detail"><small class="eyebrow">From the Labs repository</small><h1>Roadmap</h1><p>Try the previews while the full labs are in development.</p>'+
    catalog.filter(d=>!d.slug).map(d=>'<div class="planned"><small>MB-'+d.id+'</small><div><h3>'+d.title+'</h3><p>'+d.claim+'</p><small>'+(d.stage==='branch'?'In development':'Planned')+'</small>'+(['12','13'].includes(d.id)?' · <a href="#demo/'+d.id+'">Try preview →</a>':'')+'</div></div>').join('')+'</section>';
  } else {
    const flow = page==='flow';
    document.title=(flow?'Private data leaving the agent':'The agent’s workspace')+' · Missionbound Labs';
    app.innerHTML=home(flow);
    const root=app.querySelector('#desk');
    if (flow) mountFlow(root,experiment,active.signal);
    else mountDesk(root,active.signal,post);
  }
  if(page==='demos') document.querySelector('#demos').scrollIntoView();
  else window.scrollTo(0,0);
}
try {
  ({catalog,choices} = await (await fetch('/catalog')).json());
  render();
  window.addEventListener('hashchange',render);
} catch {app.textContent='Unable to load the lab catalog. Check the local server and reload.';}
