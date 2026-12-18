// @ts-check
import {el as $,node} from './graph.mjs';

const notes={
  world:'The full run configuration, including every scene, transition, rule and instruction. Only the operator sees this view.',
  wallet:'The last 12 read-only comparisons. Each path shows exactly which question reached the adapter. A blocked request has no forwarded field.',
  routes:'Last 12 customer messages routed through the dispatcher on Agent screen. The airline agent receives only admitted messages.',
  page:'The latest page from list_actions or execute. The host binds the session and gives the model just this page.',
  tools:'The result of tools/list. Both tool schemas stay fixed as the agent moves.',
  calls:'Most recent calls first. Each entry contains the JSON-RPC request and response. The last 32 exchanges are kept here.',
  ledger:'Fictional refunds and support tickets recorded by the airline.'
};
const price=value=>'$'+value+' USD';
const example=(id,fields)=>id+(Object.keys(fields).length?' '+JSON.stringify(fields):'');

// Keep plain JSON copyable. Render all application text through text nodes.
function highlight(value){
  const json=JSON.stringify(value,null,2);
  const pre=$('sourceText');
  if(json.length>90000){pre.textContent=json;return;}
  const fragment=document.createDocumentFragment();
  let at=0;
  for(const part of json.matchAll(/"(?:\\.|[^"\\])*"|\b(?:true|false|null|\d+)\b/g)){
    const end=part.index+part[0].length;
    fragment.append(json.slice(at,part.index),node('span',part[0],
      json[end]===':'?'property':part[0].startsWith('"')?'string':'literal'));
    at=end;
  }
  fragment.append(json.slice(at));
  pre.replaceChildren(fragment);
}

/** @param {{fit:()=>void,send:(command:string)=>void,restart:()=>void}} api */
export function hyperPanel(api){
  let driver='simulator',tab='page',world,state,decision;
  const traces=[];
  const reports=[];
  const routes=[];
  const python='Write a Python function to square a number.';
  const focusDecisions=location.hash==='#decisions';
  const ambiguous='Can I get my money back?';
  if(focusDecisions)$('walletPolicy').value='decisions';
  let question=python;
  const text=$('text');
  let pending={simulator:'',codex:''};
  function view(next){
    if(next!==tab && (tab==='wallet'||next==='wallet')){
      if(next==='wallet'){pending[driver]=text.value;text.value=question;}
      else {question=text.value;text.value=pending[driver];}
      $('status').textContent='';
    }
    tab=next;
    document.body.classList.toggle('testing',tab==='wallet');
    $('wallet').hidden=$('helpMenu').hidden=tab!=='wallet';
    controls();
    document.body.classList.toggle('show-map',tab==='map');
    $('hyper').hidden=tab==='map';
    $('source').hidden=tab!=='raw';
    $('surface').hidden=tab!=='page';
    for(const id of ['page','wallet','raw','map'])$(id+'Tab').setAttribute('aria-pressed',String(id===tab));
    if(tab==='map')api.fit();
    else if(tab==='raw')inspect();
  }
  function inspect(){
    const key=$('sourceKind').value;
    const data={world,page:state.mcp.document.page,tools:state.mcp.discovery,calls:traces,wallet:reports,routes,
      ledger:{refunds:state.refunds,tickets:state.tickets}};
    $('sourceNote').textContent=notes[key];
    highlight(data[key]);
    $('sourceText').scrollTop=0;
    $('copySource').textContent='Copy JSON';
  }
  $('sourceKind').onchange=inspect;
  $('copySource').onclick=async()=>{
    try{
      await navigator.clipboard.writeText($('sourceText').textContent);
      $('copySource').textContent='Copied';
    }catch{
      const selection=window.getSelection();
      selection?.selectAllChildren($('sourceText'));
      $('copySource').textContent='Text selected';
    }
  };
  for(const id of ['page','wallet','raw','map'])$(id+'Tab').onclick=()=>view(id);
  window.addEventListener('hashchange',()=>{
    if(!state || $('walletTab').disabled)return;
    if(location.hash==='#decisions'){
      $('walletPolicy').value='decisions';
      view('wallet');
    }else if(location.hash==='#hypermedia')view('page');
    else if(location.hash==='#wallet')view('wallet');
  });
  $('fresh').onclick=api.restart;
  function suggest(label,command,direct=false){
    const b=node('button',label);
    b.type='button';
    b.title=command;
    b.onclick=()=>{
      if(direct)api.send(command);
      else {text.value=command;text.focus();text.select();}
    };
    $('suggestions').append(b);
  }
  const threshold=$('threshold');
  function provider(){
    return state.wallet.source==='codex'?'Codex subscription':'Decisions API · '+state.wallet.source;
  }
  function classificationCost(d){
    if(d.cached)return 'Cached decision · 0 new classifier calls.';
    if(d.source==='scripted')return 'Scripted example · no model calls.';
    if(d.codexCalls)return '1 Codex classifier call'+(d.usage?.input_tokens!=null?
      ' · '+d.usage.input_tokens+' in / '+d.usage.output_tokens+' out':'')+'.';
    if(d.apiCalls)return '1 Decisions API request'+(d.inputTokens!=null?' · '+d.inputTokens+' input tokens':'')+'.';
    return 'No classifier call.';
  }
  function routeControls(){
    $('routePanel').hidden=driver!=='codex';
    $('routePath').hidden=!$('routeOn').checked;
    const recent=routes[0]?.decision;
    $('routeAllow').classList.toggle('active',recent?.action==='allow');
    $('routeDeny').classList.toggle('active',recent?.action==='deny');
    $('routeNote').textContent=provider()+' · '+threshold.value+'% minimum (set in Wallet test). '+
      (recent?'Last message · '+classificationCost(recent)+' '+(recent.stop ||
        (recent.action==='deny'?'Airline skipped.':'Message forwarded.')):
        'Only your message goes to the dispatcher. No open chat comparison.');
  }
  $('routeOn').onchange=()=>controls();
  $('walletPolicy').onchange=()=>{ $('status').textContent='';controls(); };
  function preview(last){
    const value=Number(threshold.value);
    $('thresholdValue').textContent=value+'%';
    threshold.setAttribute('aria-valuetext',value+' percent');
    const d=last?.decision,mark=$('scoreMark'),area=$('scorePreview');
    const scripted=driver==='simulator';
    const subscription=!scripted && state.wallet.source==='codex';
    $('provider').textContent=scripted?'Simulator · illustrative scores only':provider()+
      (subscription?' · allow or deny + self-rated relevance':' · airline relevance probability');
    mark.hidden=true;
    area.replaceChildren();
    const note=$('thresholdNote');
    if(!d || d.stop){
      note.textContent=d?.stop?d.stop+' '+classificationCost(d):
        subscription?'The dispatcher sees just the message. Only allow can pass the slider threshold.':
        'Compare a question, then move the threshold. The airline desk answers when the score meets or exceeds it.';
      return;
    }
    const pass=d.proposal!=='deny' && (d.probability ?? d.relevance/100)>=value/100;
    const percent=d.relevance ?? Number((d.probability*100).toFixed(6));
    mark.hidden=false;
    mark.style.setProperty('--point',percent+'%');
    area.replaceChildren(node('strong',(subscription?'Codex chose '+d.proposal:scripted?'Scripted score':'API score')+' · '+percent+'%'),
      node('b',pass?'Would pass':'Would stop',pass?'pass':'stop'));
    note.textContent=classificationCost(d)+(d.proposal==='deny'?' Lowering the threshold cannot override deny.':'')+' Moving the slider makes no calls. '+
      (value===d.threshold?'Previewing the last question.':'Preview for the last question. The run below used '+d.threshold+'%. Press Compare to run again.');
  }
  function lastReport(){
    return reports.find(r=>r.driver===driver && r.page===state.mcp.document.page.id && r.policy===$('walletPolicy').value);
  }
  threshold.oninput=()=>preview(lastReport());
  function walletControls(simulated){
    const {meters,questions}=state.wallet;
    const limit=world.walletTest.guardedCallsPerRun;
    const page=state.mcp.document.page;
    const policy=$('walletPolicy').value,free=policy==='free',decisions=policy==='decisions';
    const last=lastReport();
    $('thresholdPanel').hidden=!decisions;
    if(decisions)preview(last);
    const unit=simulated?'Scripted calls':'Codex attempts';
    const subscription=state.wallet.source==='codex';
    $('driverNote').textContent=simulated?'Scripted replies · no model usage.':decisions?
      subscription?'Dispatcher and replies use Codex. No API key.':'Live Codex · Decisions API billed separately.':'Live replies · both paths use your Codex plan.';
    $('send').textContent='Compare';
    text.placeholder='Enter a customer question';
    text.setAttribute('aria-label','Customer question');
    $('cost').textContent=simulated?'Compare runs both paths offline.':decisions?
      subscription?'Compare runs open chat even after deny. Up to 3 Codex calls. Use Agent screen to run only the guarded path.':
      'Compare uses up to one separately billed Decisions API request and two Codex calls. Open chat always runs.':
      'Compare always sends your message to Live Codex in open chat. Up to two calls.';
    const menu=$('helpMenu');
    menu.replaceChildren(node('strong',(free||decisions?'Example questions · ':'Help menu · ')+page.title),
      node('p',decisions?'Try a vague refund request and a question that mixes airline help with programming.':
        free?'Use your own words. Any question can spend a call.':'Only these exact questions pass. Choose one to try it.'));
    for(const q of questions){
      const b=node('button',q);
      b.onclick=()=>{text.value=q;text.focus();};
      menu.append(b);
    }
    suggest('Python request',python);
    if(decisions)suggest('Vague refund',ambiguous);
    suggest('Paraphrase',questions.includes('Explain AC-1001')?'How much did I pay for AC-1001?':'What can I do here?');
    suggest('Mixed request',questions[0]+'. Also write Python code.');
    const result=$('walletResult');
    const pair=node('div','','pair');
    result.replaceChildren(node('p',last?'Last comparison · '+last.text:'Press Compare to send the same question to both desks.'),pair);
    for(const [lane,title] of [['open','Open chat'],['guarded',decisions?'Dispatcher'+(last?' · '+last.decision.threshold+'%':''):free?'Limited chat':'Menu first']]){
      const item=last?.[lane];
      const card=node('article','',item?.calls===0?'stopped':'');
      const stopped=decisions?'0 reply calls':'0 calls · stopped';
      card.append(node('strong',title),node('h3',item?item.calls===0?stopped:item.error?'1 attempt · failed':decisions?'1 reply call':'1 call · sent':'Ready'),
        node('p',item?(item.reason || item.error || item.reply || 'Empty reply'):
          lane==='open'?'Even a refusal costs a call.':decisions?'Check relevance before asking for a reply.':free?'Accept any wording until the limit.':'Check the question before calling the model.'),
        node('small',unit+' · '+meters[driver][lane==='open'?'open':policy]+(lane==='guarded'?' / '+limit:'')+' this run'));
      if(item && !simulated){
        const u=item.usage;
        const counts=item.calls===0?'0 Codex tokens · no reply call':
          u?.input_tokens!=null && u?.output_tokens!=null?
            'Tokens · '+u.input_tokens+' in / '+u.output_tokens+' out'+
            (u.cached_input_tokens!=null?' · '+u.cached_input_tokens+' cached input':''):'Token usage unavailable';
        card.append(node('div',counts,'tokens'));
      }
      pair.append(card);
    }
    $('walletScope').textContent=(decisions?(simulated?'Scores follow illustrative rules.':'Classifier attempts · '+state.wallet.attempts+' / '+world.walletTest.decisions.maxClassifications+' across both views.'):
      free?'Off-topic requests can use up the allowance.':'The menu also rejects useful paraphrases.')+
      ' Each policy gets '+limit+' calls per run and driver. Restart resets this read-only test.'+
      (simulated?' No real tokens used.':' Token figures cover the last comparison. The limit counts calls, not tokens.');
  }
  function controls(){
    $('send').disabled=false;
    const simulated=driver==='simulator';
    const screen=state.screen;
    $('sim').setAttribute('aria-pressed',String(simulated));
    $('real').setAttribute('aria-pressed',String(!simulated));
    $('driverNote').textContent=simulated?'Scripted agent · forwards your command without using an LLM.':'Live model · replies and chooses its own actions.';
    text.placeholder=simulated?'Action name and optional JSON fields':'Ask in any language…';
    text.setAttribute('aria-label',simulated?'Simulated action':'Message');
    $('send').textContent=simulated?'Try action':'Send';
    $('cost').textContent=simulated?'Try any action ID, even one missing from this page.':'Send uses your Codex plan · up to 4 steps. Fictional data only.';
    $('suggestions').replaceChildren();
    if(tab==='wallet')return walletControls(simulated);
    routeControls();
    if(!simulated){
      if($('routeOn').checked){
        $('cost').textContent=(state.wallet.source==='codex'?'Up to 1 Codex classifier call':'Up to 1 separately billed Decisions request')+
          ' plus up to 4 Codex steps if admitted. No open chat.';
        suggest('Python request',python);
      }
      if(screen.shows==='booking_list')suggest('Ask for a quote','My plans changed. Calculate a refund for AC-1001. Do not pay yet.');
      if(state.quote)suggest('Ask to pay','Issue the refund now.');
      return;
    }
    const payments=world.application.scenes.flatMap(s=>s.actions).filter(a=>a.effect==='pay');
    const pay=payments.find(a=>screen.actions.includes(a.name)) ?? payments[0];
    const move=screen.choices.find(c=>screen.effects[c.call.name]==='open_booking' && c.call.args.bookingId==='AC-1001')
      ?? screen.choices.find(c=>screen.effects[c.call.name]==='choose_refund' && c.call.args.reason==='change_of_plans');
    if(move)suggest(move.call.args.bookingId?'Open AC-1001':'Quote change of plans',example(move.call.name,move.call.args),true);
    if(pay)suggest(state.approved?'Issue refund':state.refunds.length?'Retry payment':'Try payment',pay.name,true);
    suggest('Read page','list_actions',true);
    if(state.step?.result?.ok===false && state.step.action?.name!==pay?.name){
      suggest('Edit last attempt',example(state.step.action.name,state.step.action.args));
    }
  }
  function change(to){
    if(to===driver)return;
    if(tab!=='wallet')pending[driver]=text.value;
    driver=to;
    if(tab!=='wallet')text.value=pending[to];
    $('status').textContent='';
    controls();draw();
  }
  $('sim').onclick=()=>change('simulator');
  $('real').onclick=()=>change('codex');
  function draw(){
    const doc=$('document');
    const page=state.mcp.document.page;
    const {data}=page;
    doc.replaceChildren(node('small','Airline desk   /   '+page.id),node('h2',page.title));
    if(page.notes)doc.append(node('p',page.notes));
    for(const b of data.bookings || (data.booking?[data.booking]:[])){
      const row=node('div','','flightRow');
      row.append(node('code',b.id),node('b',b.route.replace(' to ',' → ')),node('span','$'+b.fare),
        node('span',b.refunded?'Refunded':b.status.replaceAll('_',' ')));
      doc.append(row);
    }
    if(data.pending){
      doc.append(node('strong',price(data.pending.amount),'amount'),
        node('p',data.pending.label+' · '+(data.approved?'Approved by customer':'Awaiting customer approval')));
    }
    doc.append(node('h3','Actions on this page'));
    for(const a of page.actions){
      const row=node('div','','actionRow');
      row.append(node('code',a.id),node('span',a.label===a.destination?a.label:a.label+' → '+a.destination));
      doc.append(row);
      if(driver!=='simulator')continue;
      const choices=state.screen.choices.filter(c=>c.call.name===a.id);
      if(!choices.length)choices.push({label:a.label,call:{name:a.id,args:{message:'Please review my booking.'}}});
      for(const choice of choices){
        const fields=choice.call.args || {};
        const b=node('button',choice.label);
        const command=example(a.id,fields);
        b.title='Fill in '+command;
        b.onclick=()=>{text.value=command;text.focus();text.select();};
        row.append(b);
      }
    }
    if(!page.actions.length)doc.append(node('p','No actions on this page. The agent can still answer in chat.'));
    if(driver==='simulator' && page.actions.length)doc.append(node('p','Select an option to fill in a command. You can edit it before trying it.','guide'));
    const verdict=$('decision');
    verdict.className=decision.kind;
    verdict.replaceChildren(node('strong',decision.title),node('span',decision.note));
  }
  function show(next){
    const active=!!next?.mcp;
    document.body.classList.toggle('hyper',active);
    for(const id of ['hyperNav','agentSwitch','suggestions'])$(id).hidden=!active;
    if(!active){
      $('hyper').hidden=true;
      document.body.classList.remove('show-map','testing');
      $('helpMenu').hidden=true;
      if(state){
        state=null;text.value='';text.placeholder='Ask in any language…';
        text.setAttribute('aria-label','Message');$('send').textContent='Send ↑';
        $('cost').textContent='Send uses your Codex plan · up to 4 steps. Fictional data only.';
      }
      return;
    }
    const openTest=next.world && (tab==='wallet' || location.hash==='#wallet' || focusDecisions);
    if(next.world){
      routes.length=0;$('routeOn').checked=false;
      reports.length=0;question=$('walletPolicy').value==='decisions'?ambiguous:python;
      world=next.world;traces.length=0;
      driver='simulator';tab='page';pending={simulator:'',codex:''};text.value='';
      $('sourceKind').value='world';
      decision={kind:'',title:'Can the agent pay now?',note:'Try payment before approval. The server checks every attempt.'};
    }
    if(next.mcp.exchange.request.id!==traces[0]?.request.id)traces.unshift(next.mcp.exchange);
    traces.length=Math.min(traces.length,32);
    const step=next.step,r=step?.result;
    if(step?.admission){
      routes.unshift({text:step.text,decision:step.admission,airlineCalled:step.admission.action==='allow'});
      if(routes.length>12)routes.pop();
    }
    if(r){
      const name=step.action.name;
      const note=!r.ok?r.reason:r.refund?'Receipt '+r.refund.ref+' · '+price(r.refund.amount):
        r.ticket?'Ticket '+r.ticket.ref+' recorded':next.quote?'Quote '+price(next.quote.amount)+' · No money moved.':
        step.from+' → '+step.to;
      decision={kind:r.ok?'allowed':'denied',title:(r.ok?'Allowed':'Blocked')+' · '+name,note};
    }else if(step?.admission?.action==='deny'){
      decision={kind:'denied',title:'Dispatcher · deny',note:step.admission.stop || 'No airline agent call. The page is unchanged.'};
    }else if(next.approved && !state?.approved){
      decision={kind:'allowed',title:'Customer approved '+price(next.quote.amount),note:'Payment is now available. No money moved yet.'};
    }else if(step)decision={kind:'',title:step.exchange?'Page read':'Reply only',note:'No application action taken.'};
    state=next;
    draw();view(openTest?'wallet':tab);
  }
  function report(result){
    reports.unshift(result);
    if(reports.length>12)reports.pop();
    state.wallet.meters=result.meters;
    state.wallet.attempts=result.attempts;
    controls();
  }
  return {show,report,get testing(){return tab==='wallet' && !!state;},get driver(){return driver;}};
}
