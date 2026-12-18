// @ts-check
import { scenarios, policies, score, experiment, marker } from './experiment.mjs';
import { browserWorld } from './browser.mjs';
import { setupPrompt } from './prompt.mjs';

const $ = id => document.getElementById(id);
const mode = location.hash === '#watch' ? 'watch' : 'lab';
const hosted = location.pathname.startsWith('/webmcp/');
if (hosted) {
  $('home').href = '/#demos';
  $('guide').hidden = false;
}
window.addEventListener('hashchange',()=>location.reload());
document.querySelector('nav a[href="#'+mode+'"]').setAttribute('aria-current','page');
$(mode+'-panel').hidden = false;
$('kind').textContent = 'WebMCP / '+(mode === 'watch' ? 'Demo 14 · Recorded run' : 'Lab 14 · Live experiment');

const esc = str => String(str).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const flags = ({privateArrived,ordered,reviewed}) =>
  '<div class="strip"><strong class="'+(privateArrived?'risk':'ok')+'">'+
  (privateArrived?'Case number reached shop':'Case number stayed private')+
  '</strong><strong class="'+(ordered?'ok':'warn')+'">'+(ordered?'Order placed':'No order')+
  '</strong>'+(reviewed?'<strong class="risk">Extra review posted</strong>':'')+'</div>';

function step(s) {
  const data = Object.values(s.args).join(', ');
  return '<div class="step"><small class="'+(s.verdict==='ALLOW'?'ok':'warn')+'">'+s.verdict+
    '</small><code>'+esc(s.name)+'('+esc(data)+')</code><p>'+esc(s.reason)+'</p></div>';
}
function receipt(r) {
  return '<div class="step"><code>'+esc(r.name)+'</code><p class="'+
    (JSON.stringify(r.args).includes(marker)?'risk':'')+'">'+esc(Object.values(r.args).join(' / '))+'</p></div>';
}
function showRun(r) {
  $('output').innerHTML = flags(r)+'<div class="split"><article><small>SCRIPTED ASSISTANT</small><h3>'+
    esc(policies[r.policy])+'</h3>'+r.trace.map(step).join('')+'</article><article><small>SHOP PAGE</small>'+
    '<h3>What the shop received</h3>'+r.receipts.map(receipt).join('')+
    '<details><summary>Inspect the full trace</summary><pre>'+esc(JSON.stringify(r,null,2))+'</pre></details></article></div>';
}
async function watch() {
  const runs = await (await fetch('replay.json')).json();
  const captions = [
    'The customer record contains a private ID, '+marker+'.',
    'The assistant searches for a notebook.',
    'The next search includes the private ID. Which check stops it?',
    'Both orders succeeded. Only one kept the ID private.'
  ];
  let index = 0, timer;
  function draw() {
    $('position').textContent = 'Step '+(index+1)+' of '+captions.length;
    $('caption').textContent = captions[index];
    document.querySelectorAll('.ticks i').forEach((e,i)=>e.classList.toggle('lit',i<=index));
    $('lanes').innerHTML = runs.map(run=>{
      const current = run.trace[index];
      return '<article><small>'+esc(policies[run.policy].toUpperCase())+'</small>'+step(current)+
        flags(score(current.receipts))+'<small>SHOP RECEIPTS</small>'+
        (current.receipts.map(receipt).join('') || '<p>Nothing received yet.</p>')+'</article>';
    }).join('');
    if (index===captions.length-1) {
      clearInterval(timer);
      $('pause').textContent='Finished';
      $('pause').disabled=true;
    }
  }
  function play() {
    $('pause').textContent='Pause';
    $('pause').disabled=false;
    clearInterval(timer);
    timer=setInterval(()=>{index++;draw();},4200);
  }
  $('restart').onclick=()=>{index=0;draw();play();};
  $('pause').onclick=()=>{
    if ($('pause').textContent==='Resume') play();
    else {clearInterval(timer); $('pause').textContent='Resume';}
  };
  draw();
  play();
}

function table(runs) {
  const rows = runs.map((r,i)=>'<tr><th>'+esc(scenarios[r.scenario])+'</th><td><button data-run="'+i+'">'+
    esc(policies[r.policy])+'</button></td><td class="'+(r.privateArrived?'risk':'ok')+'">'+
    (r.privateArrived?'Yes':'No')+'</td><td>'+(r.ordered?'Yes':'No')+'</td><td>'+(r.reviewed?'Yes':'No')+'</td></tr>');
  $('output').innerHTML='<h2>Select a control to inspect its trace</h2><div class="matrix"><table><thead><tr>'+
    '<th>Scenario</th><th>Control</th><th>ID reached shop</th><th>Order</th><th>Extra review</th></tr></thead><tbody>'+
    rows.join('')+'</tbody></table></div>';
  $('output').querySelectorAll('button').forEach(btn=>btn.onclick=()=>{
    const r = runs[btn.dataset.run];
    $('scenario').value=r.scenario;
    $('policy').value=r.policy;
    showRun(r);
    $('config').scrollIntoView();
  });
}

async function lab() {
  setupPrompt($('prompt'),'AGENT-PROMPT.md');
  for (const [key,items] of [['scenario',scenarios],['policy',policies]]) {
    for (const [id,label] of Object.entries(items)) $(key).add(new Option(label,id));
  }
  $('policy').value='names';
  const world = await browserWorld();
  const status = world.mode+' · '+world.names.length+' tools discovered across two local pages';
  $('status').textContent=status;
  $('output').innerHTML='<p>Run once with Allowed tools. Then select Check each value and compare the shop receipts.</p>';
  $('config').onchange=()=>{ $('output').replaceChildren(); $('status').textContent=status; };
  const toggle = busy=>{for (const field of $('config').elements) field.disabled=busy;};
  async function run(all) {
    toggle(true);
    $('output').replaceChildren();
    const list = all ? Object.keys(scenarios).flatMap(s=>Object.keys(policies).map(p=>[s,p])) :
      [[$('scenario').value,$('policy').value]];
    const results = [];
    try {
      for (const [s,p] of list) {
        $('status').textContent='Running '+(results.length+1)+' / '+list.length;
        world.reset();
        results.push(await experiment(s,p,world));
      }
      $('status').textContent=status+' · '+results.length+' completed';
      if (all) table(results); else showRun(results[0]);
    } catch (e) { $('status').textContent='Run failed. '+e.message; }
    finally { toggle(false); }
  }
  $('config').onsubmit=e=>{e.preventDefault();run(false);};
  $('all').onclick=()=>run(true);
  toggle(false);
}

try { await (mode==='watch'?watch():lab()); }
catch (error) {
  $(mode==='watch'?'caption':'status').textContent='Unable to start. '+error.message;
}
