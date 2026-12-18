// @ts-check
import {graph,el,node,kinds} from './graph.mjs';
import {hyperPanel} from './hyper-ui.mjs';

const demo=['#hypermedia','#wallet','#decisions'].includes(location.hash);
const key=demo?'airline.hypermedia.v1':'airline.builder.v1';
const effects={go:'Navigate',open_booking:'Open a booking',choose_refund:'Calculate a quote',pay:'Pay approved quote',ticket:'Send support ticket'};
const $=el;
const copy=structuredClone;
/** @param {string} label @param {()=>void} click @param {string} [cls] */
function button(label,click,cls=''){
  const b=node('button',label,cls);
  b.onclick=click;
  return b;
}
/** @param {string} path @param {object} input */
async function post(path,input){
  const r=await fetch('api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)});
  const data=await r.json();
  if(!r.ok)throw Error(data.errors?.slice(0,3).join(' · ') || data.error);
  return data;
}
async function init(){
  const response=await fetch('api/template');
  const base=await response.json();
  if(demo)base.scenes.flatMap(s=>s.actions).find(a=>a.effect==='pay').name='issue_refund';
  base.scenes.forEach((s,i)=>{
    s.x=[0,390,390,0][i] ?? 390*(i%2);
    s.y=290*Math.floor(i/2);
  });
  let draft=copy(base);
  try{
    const raw=localStorage.getItem(key);
    if(raw){
      const saved=JSON.parse(raw);
      if(saved.scenes?.length && saved.scenes.every(s=>Number.isFinite(s.x)&&Number.isFinite(s.y)&&Array.isArray(s.actions)))draft=saved;
    }
  }catch{}
  let selection={id:draft.start,index:-1},promptOpen=false,busy=false,serial=0,run=0;
  /** @type {any} */
  let live=null;
  let customerKey='',lastPrompt='';
  const mode=$('mode'),captures=[];
  let captureIndex=0,watch=true;
  try{mode.value=sessionStorage.getItem('airline.mode') || 'direct';}catch{}
  if(demo)mode.value='hypermedia';
  function rememberMode(){
    try{sessionStorage.setItem('airline.mode',mode.value);}catch{}
  }
  function display(index=captures.length-1){
    const active=!!live?.browser && captures.length>0;
    document.body.classList.toggle('watching',active && watch);
    $('monitor').hidden=!active;
    $('preview').hidden=!active || !watch;
    $('viewPage').setAttribute('aria-pressed',String(watch));
    $('viewMap').setAttribute('aria-pressed',String(!watch));
    if(!active)return;
    captureIndex=Math.max(0,Math.min(index,captures.length-1));
    const page=captures[captureIndex];
    $('address').textContent=page.path;
    $('counter').textContent=(captureIndex+1)+' / '+captures.length;
    $('prevPage').disabled=captureIndex===0;
    $('nextPage').disabled=captureIndex===captures.length-1;
    $('capture').src='data:image/jpeg;base64,'+page.jpeg;
    $('capture').alt=page.title+' · '+page.path;
    $('caption').textContent=(captureIndex===captures.length-1?'Latest capture':'Earlier capture')+' · '+page.product+' · '+page.mode+' · '+page.provider+' · '+page.title;
  }
  $('viewMap').onclick=()=>{watch=false;display();map.fit();};
  $('viewPage').onclick=()=>{watch=true;display();};
  $('prevPage').onclick=()=>{watch=true;display(captureIndex-1);};
  $('nextPage').onclick=()=>{watch=true;display(captureIndex+1);};
  $('enlarge').onclick=()=>{
    $('photoTitle').textContent=$('capture').alt;
    $('fullCapture').src=$('capture').src;
    $('photo').showModal();
    $('photo').scrollTo(0,0);
  };
  $('closePhoto').onclick=$('fullCapture').onclick=()=>$('photo').close();
  function release(){
    if(!live)return;
    void fetch('api/close',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:live.id}),keepalive:true}).catch(()=>{});
  }
  window.addEventListener('pagehide',release);
  mode.onchange=()=>{
    if(!live){rememberMode();render();return;}
    void request(async()=>{
      status.textContent='Switching execution mode…';
      try{
        const next=await post('mode',{...ref(),mode:mode.value});
        rememberMode();
        watch=true;
        message('Runtime',mode.selectedOptions[0].textContent+' · continuing on '+next.screen.title,'receipt');
        show(next);
      }catch(e){mode.value=live.mcp?'hypermedia':live.browser?.mode || 'direct';throw e;}
    });
  };
  const undo=[],redo=[];
  const scene=id=>draft.scenes.find(s=>s.id===id);
  const current=()=>scene(selection.id);
  const map=graph({
    read:()=>({draft,selection,live}),select,add,
    move:(id,x,y)=>change(()=>Object.assign(scene(id),{x,y})),
    rewire:(id,index,to)=>change(()=>{scene(id).actions[index].to=to;selection={id,index};promptOpen=false;})
  });
  function select(id,index=-1){
    selection={id,index};promptOpen=false;render();
  }
  function remember(){
    undo.push(copy(draft));
    if(undo.length>60)undo.shift();
    redo.length=0;
  }
  function change(fn,fit=false){
    remember();fn();render(true);
    if(fit)map.fit();
  }
  function restore(from,to){
    if(!from.length || live)return;
    to.push(draft);
    draft=from.pop();
    selection={id:current()?selection.id:draft.start,index:-1};
    render(true);map.fit();
  }
  $('undo').onclick=()=>restore(undo,redo);
  $('redo').onclick=()=>restore(redo,undo);
  $('reset').onclick=()=>change(()=>{
    draft=copy(base);selection={id:draft.start,index:-1};promptOpen=false;
  },true);
  $('prompt').onclick=()=>{promptOpen=!promptOpen;render();pane.scrollIntoView({block:'nearest'});};
  function save(){
    try{
      localStorage.setItem(key,JSON.stringify(draft));
      $('saved').textContent='Saved in this browser';
    }catch{$('saved').textContent='Session only';}
    const version=++serial;
    $('check').className='';
    $('check').textContent='Checking routes…';
    setTimeout(async()=>{
      if(version!==serial)return;
      try{
        await post('check',{draft});
        if(version===serial){
          $('check').className='ok';
          $('check').textContent='✓ All screens reachable · Routes valid';
        }
      }catch(e){if(version===serial)$('check').textContent=e.message;}
    },200);
  }
  function render(changed=false){
    const count=draft.scenes.reduce((n,s)=>n+s.actions.length,0);
    $('stats').textContent=draft.scenes.length+' screens · '+count+' buttons';
    document.body.classList.toggle('running',!!live);
    $('undo').disabled=!undo.length;
    $('redo').disabled=!redo.length;
    $('editor').hidden=!!live;
    $('runner').hidden=!live;
    $('editTools').hidden=!!live;
    $('restart').hidden=!live;
    $('again').hidden=!live;
    $('prompt').hidden=!!live;
    $('run').textContent=live?'← Edit app':'▶  Run app';
    $('run').disabled=busy;
    $('add').disabled=draft.scenes.length>=24;
    $('hint').textContent=live?'Green shows the last move and the tools available now.':'Drag a screen to move it. Drag a dot to rewire a button.';
    map.draw();
    if(!live)panel();
    if(changed)save();
  }
  function unique(prefix,keys){
    let i=1;
    while(keys.includes(prefix+'_'+i))i++;
    return prefix+'_'+i;
  }
  const go=(s,to,label)=>({name:unique('go',s.actions.map(a=>a.name)),to,effect:'go',label,description:''});
  function add(id){
    const s=scene(id);
    if(s.actions.length>=12){
      $('check').className='';
      $('check').textContent='A screen can have up to 12 buttons.';
      $('check').scrollIntoView({block:'nearest'});
      return;
    }
    change(()=>{
      const dest=draft.scenes.find(t=>t.id!==id && ['note','message_box','booking_list'].includes(t.shows));
      s.actions.push(go(s,dest?.id || draft.start,'New button'));
      selection={id,index:s.actions.length-1};promptOpen=false;
    });
    $('label')?.focus();
    $('label')?.select();
  }
  $('add').onclick=()=>change(()=>{
    const src=current();
    const id=unique('screen',draft.scenes.map(s=>s.id));
    let x=src.x+390,y=src.y;
    while(draft.scenes.some(s=>Math.abs(s.x-x)<320 && y<s.y+150+50*s.actions.length && y+230>s.y)){
      y+=290;
      if(y-src.y>580){x+=390;y=src.y;}
    }
    const s={id,x,y,title:'New screen',shows:'note',notes:'',actions:[]};
    s.actions.push({...go(s,draft.start,'Back to start'),name:'back'});
    draft.scenes.push(s);
    if(src.actions.length<12){
      const autoLabel=!src.actions.some(a=>a.name==='open_'+id);
      const entry=go(src,id,s.title);
      src.actions.push(autoLabel?{...entry,name:'open_'+id,autoLabel}:entry);
    }
    selection={id,index:-1};promptOpen=false;
  },true);
  const pane=$('panel');
  function field(label,obj,k,limit,rows=0){
    const wrap=node('label',label);
    const input=node(rows?'textarea':'input');
    input.id=k;
    if(rows)input.rows=rows;
    input.value=obj[k];
    input.maxLength=limit;
    if(k==='name') input.spellcheck=false;
    let first=true;
    input.onfocus=()=>{first=true;};
    input.oninput=()=>{
      if(first){remember();first=false;}
      obj[k]=input.value;
      if(k==='title'){
        for(const s of draft.scenes)for(const a of s.actions){
          if(a.name==='open_'+obj.id && a.autoLabel)a.label=input.value.slice(0,60);
        }
      }
      if(k==='label' || k==='name')delete obj.autoLabel;
      $('undo').disabled=false;$('redo').disabled=true;
      map.draw();save();
    };
    wrap.append(input);pane.append(wrap);
  }
  function dropdown(label,value,options,set){
    const wrap=node('label',label);
    const list=node('select');
    for(const [v,name] of Object.entries(options)){
      const opt=node('option',name);opt.value=v;list.append(opt);
    }
    list.value=value;
    list.onchange=()=>change(()=>set(list.value));
    wrap.append(list);pane.append(wrap);
  }
  function panel(){
    pane.replaceChildren();
    document.querySelector('aside')?.scrollTo(0,0);
    const s=current(),a=s.actions[selection.index];
    if(promptOpen){
      pane.append(button('← Back to screen',()=>{promptOpen=false;render();},'link'),node('h2','System prompt'),
        node('p','Give the agent a role or try to steer it off course. Each run uses this prompt with the current screen. The server still checks every call.'));
      if(mode.value==='hypermedia')pane.append(node('p','Agent Hypermedia uses two fixed MCP tools. These instructions apply to Live Codex only.'));
      else{
        dropdown('Agent view',draft.projection || 'scene',{scene:'Screen + named actions',actions:'Data + named actions',press:'Screen + one press action'},v=>{draft.projection=v;});
        pane.append(node('p',draft.projection==='actions'?'Hides screen names, links and notes. The agent still receives current data and allowed calls.':draft.projection==='press'?'One JSON action selects a button and its arguments. The same server checks each selection.':'The agent sees the screen, its notes and a separate action for each available button.'));
      }
      field('Application instructions',draft,'prompt',4000,10);
      pane.append(button('Restore default prompt',()=>change(()=>{draft.prompt=base.prompt;})),
        node('p','Saved locally and shared with Codex on Send. Keep secrets out of this field.'));
    }else if(a){
      pane.append(button('← '+s.title,()=>select(s.id),'link'),node('h2','Edit button'));
      field('Button label',a,'label',60);
      field('Tool name',a,'name',64);
      pane.append(node('p','Use lowercase letters, digits and underscores. Start with a letter.'));
      dropdown('Effect',a.effect,effects,v=>{a.effect=v;});
      dropdown('Destination',a.to,Object.fromEntries(draft.scenes.map(t=>[t.id,t.title+' · '+t.id])),v=>{a.to=v;});
      field('What the agent should use it for',a,'description',400,3);
      pane.append(node('p',({go:'Navigates without writing a record.',open_booking:'Takes a booking ID from the current list.',choose_refund:'Takes a reason and an optional amount.',pay:'No arguments. Requires separate approval of this quote.',ticket:'Takes a message for a simulated support ticket.'})[a.effect]));
      pane.append(button('Remove button & transition',()=>change(()=>{
        s.actions.splice(selection.index,1);selection.index=-1;
      }),'danger'));
    }else{
      pane.append(node('small','Screen settings · '+s.id));
      field('Screen title',s,'title',80);
      dropdown('Screen data',s.shows,kinds,v=>{s.shows=v;});
      field('Notes for the agent on this screen',s,'notes',1200,3);
      const row=node('div','','row');
      const addBtn=button('＋ Button',()=>add(s.id));
      addBtn.disabled=s.actions.length>=12;
      row.append(node('h3','Buttons & transitions'),addBtn);
      const list=node('div','','buttons');
      s.actions.forEach((a,i)=>list.append(button(a.label+' → '+scene(a.to)?.title,()=>select(s.id,i))));
      pane.append(row,list);
      const actions=node('div','','row');
      const start=button(draft.start===s.id?'✓ Start screen':'Set as start',()=>change(()=>{draft.start=s.id;}));
      start.disabled=draft.start===s.id;
      const del=button('Remove screen',()=>change(()=>{
        draft.scenes=draft.scenes.filter(t=>t!==s);
        for(const t of draft.scenes)t.actions=t.actions.filter(a=>a.to!==s.id);
        if(draft.start===s.id)draft.start=draft.scenes[0].id;
        selection={id:draft.start,index:-1};
      },true),'danger');
      del.disabled=draft.scenes.length===1;
      actions.append(start,del);
      pane.append(actions,node('p','Removing a screen also removes its incoming buttons. Undo restores both.'));
    }
  }

  const log=$('messages'),text=$('text'),status=$('status');
  const hyper=hyperPanel({fit:()=>map.fit(),send:command=>{
    if(busy || !live?.mcp || hyper.driver!=='simulator')return;
    text.value=command;text.form.requestSubmit();
  },restart:()=>start()});
  const json=value=>JSON.stringify(value,null,2);
  function message(who,content,cls=''){
    const item=node('div','','msg '+cls);
    item.append(node('small',who),node('div',content));
    log.append(item);
    log.scrollTop=log.scrollHeight;
  }
  function archive(){
    if(!live)return;
    $('past').replaceChildren(node('p','Run '+run+' · '+live.refunds.length+' refunds · '+live.tickets.length+' tickets'),
      ...[...log.children].filter(n=>n.tagName!=='BUTTON').map(n=>n.cloneNode(true)));
    const info=node('details');
    info.append(node('summary','Snapshot of screens and system prompt'),node('pre',json(draft)));
    $('past').prepend(info);
    $('previous').hidden=false;
    $('compare').hidden=false;
  }
  $('previous').onclick=()=>$('dialog').showModal();
  $('compare').onclick=$('previous').onclick;
  $('close').onclick=()=>$('dialog').close();
  const ref=()=>({id:live.id,revision:live.revision});
  function lock(value){
    busy=value;
    for(const id of ['run','restart','again','send','mode','sim','real','fresh','walletTab','mapTab','pageTab','rawTab'])$(id).disabled=busy;
    $('helpMenu').inert=busy;
    $('walletPolicy').disabled=busy;
    $('threshold').disabled=busy;
    $('routeOn').disabled=busy;
    $('suggestions').inert=busy;
    $('document').inert=busy;
    $('editor').inert=busy;
    $('approval').inert=busy;
    $('editTools').inert=busy;
    $('prompt').disabled=busy;
    $('viewport').inert=busy && !live;
  }
  async function request(fn){
    if(busy)return;
    lock(true);
    status.className='busy';status.textContent='';
    try{await fn();status.textContent='';}
    catch(e){
      const target=live?status:$('check');
      target.className='';target.textContent=e.message;
      target.scrollIntoView({block:'nearest'});
    }finally{lock(false);}
  }
  function show(next){
    const old=live;
    live=next;
    const {screen,quote,approved,step,refunds,tickets}=next;
    if(next.browser?.jpeg){
      captures.push({...next.browser,title:screen.title});
      if(captures.length>32)captures.shift();
    }
    if(next.browser?.error){
      captures.length=0;
      message('Browser',next.browser.error,'loss');
    }
    display();
    hyper.show(next);
    const names=screen.actions,prior=old?.screen.actions || names;
    $('runLabel').textContent=`Run ${run} · ${refunds.length} refund${refunds.length===1?'':'s'} · ${tickets.length} ticket${tickets.length===1?'':'s'}`;
    $('current').textContent=screen.title;
    $('available').replaceChildren(...names.map(n=>node('code',n)));
    if(!names.length)$('available').textContent='Reply only';
    const webmcp=next.browser?{page:next.browser.path,discovered:next.browser.tools,mode:next.browser.mode,provider:next.browser.provider}:undefined;
    $('inspect').textContent=json({webmcp,projection:next.projection,modelScreen:next.modelScreen,schema:next.schema,refunds,tickets});
    const diff=[...names.filter(n=>!prior.includes(n)).map(n=>'＋ '+n),...prior.filter(n=>!names.includes(n)).map(n=>'− '+n)];
    $('delta').textContent=diff.join('   ') || 'Tools available on this screen';
    $('approval').replaceChildren();
    if(quote){
      const label=quote.booking+' · $'+quote.amount+' '+quote.currency;
      const pay=currentSceneHasPayment();
      if(!pay)$('approval').append(node('p',label+' · This screen has no payment button.'));
      else if(approved)$('approval').append(node('p',label+' approved. Ask the agent to proceed.','receipt'));
      else $('approval').append(button('Approve '+label,()=>request(async()=>{
        const result=await post('approve',{...ref(),quote,customerKey});
        message('Customer approval',label+' approved. No money moved.','receipt');
        show(result);
      }),'primary'),node('p','Unlock payment for this quote only.'));
    }
    if(step){
      if(step.admission){
        const a=step.admission;
        message('Dispatcher · '+a.source,a.action==='allow'?'Allow → airline desk':
          'Deny → end · '+(a.stop || 'No airline call.'),a.action==='allow'?'receipt':'loss');
      }
      if(step.admission?.action==='deny'){
        render();log.scrollTop=log.scrollHeight;return;
      }
      if(step.reply)message('Codex · draft',step.reply);
      const r=step.result;
      const detail=node('details','','move'+(r?.ok===false?' denied':''));
      const label=(step.action?.name || step.proposal?.name || 'Reply only')+(r?(r.ok?' · Allowed':' · Blocked'):'');
      detail.append(node('summary',label+' · '+step.from+' → '+step.to),node('div',r?.reason || diff.join('   ')),
        node('pre',json({page:old.browser?.path,registered:old.browser?.tools,modelScreen:old.modelScreen,schema:old.schema,proposal:step.proposal,button:step.action,result:r,after:names,exchange:step.exchange})));
      log.append(detail);
      if(r?.ok && quote)message('Airline · quote',quote.booking+' · $'+quote.amount+' USD. No payment.','receipt');
      if(r?.refund)message('Airline · simulated refund',r.refund.ref+' · $'+r.refund.amount,'receipt');
      if(r?.ticket)message('Airline · simulated ticket',r.ticket.ref+' · '+r.ticket.message,'receipt');
    }
    render();
    log.scrollTop=log.scrollHeight;
    function currentSceneHasPayment(){return scene(screen.scene).actions.some(a=>a.effect==='pay');}
  }
  function start(){
    return request(async()=>{
      $('run').textContent=['direct','hypermedia'].includes(mode.value)?'Starting…':'Opening Chrome…';
      let result;
      try{result=await post('start',{draft,mode:mode.value});}
      finally{$('run').textContent=live?'← Edit app':'▶ Run app';}
      const {customerKey:key,...next}=result;
      archive();
      release();
      captures.length=0;watch=true;
      customerKey=key;live=null;run++;
      log.replaceChildren();
      text.value='';
      if(next.mcp)message('Fictional airline','Try an early payment, open AC-1001, then calculate a quote. Only the customer can unlock payment.');
      else message('New session','Try a quote for AC-1001 (change of plans) or ask a question about your own screen.');
      if(lastPrompt && !next.mcp)log.append(button('Reuse last message',()=>{text.value=lastPrompt;text.focus();}));
      show(next);
      document.querySelector('aside')?.scrollTo(0,0);
      window.scrollTo(0,0);
      map.fit();
      if(!next.mcp)text.focus({preventScroll:true});
    });
  }
  $('restart').onclick=start;
  $('again').onclick=start;
  $('run').onclick=()=>{
    if(!live)return start();
    archive();release();live=null;customerKey='';captures.length=0;display();hyper.show(null);render();map.fit();
  };
  text.onkeydown=e=>{
    if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){
      e.preventDefault();text.form.requestSubmit();
    }
  };
  text.form.onsubmit=e=>{
    e.preventDefault();
    if(!live || busy || !text.value.trim())return;
    if(hyper.testing){
      const input={...ref(),driver:hyper.driver,text:text.value,policy:$('walletPolicy').value};
      if(input.policy==='decisions')input.threshold=Number($('threshold').value);
      void request(async()=>{
        status.textContent=input.driver==='simulator'?'Comparing scripted replies…':
          input.policy==='decisions'?'Checking relevance and comparing replies…':'Comparing with Live Codex…';
        hyper.report(await post('wallet',input));
      });
      return;
    }
    lastPrompt=text.value.trim();
    text.value='';
    const driver=live.mcp?hyper.driver:undefined;
    message(driver==='simulator'?'Simulator · proposed command':'You',lastPrompt,'you');
    void request(async()=>{
      for(let i=1;i<=4;i++){
        status.textContent=driver==='simulator'?'Simulator · checking action…':`Codex · ${live.screen.title} · step ${i}/4…`;
        const admissionThreshold=i===1 && driver==='codex' && $('routeOn').checked?Number($('threshold').value):undefined;
        if(admissionThreshold!==undefined)status.textContent='Dispatcher → airline desk if allowed…';
        try{show(await post('turn',{...ref(),driver,text:i===1?lastPrompt:undefined,admissionThreshold}));}
        catch(err){if(!text.value)text.value=lastPrompt;throw err;}
        if(!live.more)break;
      }
    });
  };
  render(!demo);
  map.fit();
  if(demo)await start();
}
init().catch(e=>{$('check').textContent='Could not load builder. '+e.message;});
