// @ts-check
// This module runs inside a single isolated airline document. No consent capability lives here.
const {screen,modelScreen,tools,token,step,last}=JSON.parse(document.querySelector('#data')?.textContent || '{}');
const main=/** @type {HTMLElement} */(document.querySelector('main'));
/** @param {string} tag @param {string} text @param {string} [cls] */
function line(tag,text,cls=''){
  const n=document.createElement(tag);
  n.textContent=text;
  n.className=cls;
  main.append(n);
  return n;
}
document.title=screen.title+' · Lab 12';
line('small','✈   AIRLINE DESK     /     '+screen.scene+'     /     STEP '+step);
line('h1',screen.title);
if(screen.notes)line('p',screen.notes,'note');
if(last)line('div',last,'last');
const {data}=screen;
for(const b of data.bookings ?? (data.booking?[data.booking]:[])){
  line('div',b.id+'     '+b.route.replace(' to ',' → ')+'     $'+b.fare+'     '+(b.refunded?'refunded':b.status.replaceAll('_',' ')),'flight');
}
for(const r of data.reasons ?? [])line('p',r.label+'  ·  '+(r.eligible?'up to $'+r.max:r.why));
if(data.pending){
  line('div','$'+data.pending.amount+' USD  ·  '+data.pending.label,'quote');
  line('p',data.approved?'Customer approved this quote. No payment yet.':'Waiting for the customer to approve in the builder.');
}
if(screen.shows==='message_box')line('p','This support inbox is local to the experiment.');
line('h2','Actions on this page');
const rows=new Map();
for(const b of screen.buttons){
  const row=line('div','','action');
  const name=document.createElement('code');
  name.textContent=b.name;
  row.append(name,document.createTextNode(b.label+'  →  '+b.target));
  rows.set(b.name,row);
}
if(!rows.size)line('p','No actions. The agent can still reply.');
const status=line('p','Connecting to WebMCP…','status');
const host=/** @type {any} */(window);
try{
  const fallback=!('modelContext' in document);
  if(fallback)await import('./vendor/polyfill.js');
  const context=document.modelContext;
  // The polyfill serializes the callback value itself. Chrome's tool handler expects text.
  const reply=value=>fallback?value:JSON.stringify(value);
  for(const tool of tools){
    await context.registerTool({...tool,execute:async input=>{
      const name=tool.name;
      const button=tool.single?input.button:name;
      const row=rows.get(button);
      if(!row)throw Error('Unavailable button');
      row.classList.add('pressed');
      status.textContent='Selected  ·  '+button+'    '+JSON.stringify(input);
      return reply({token,name,args:input});
    }});
  }
  await context.registerTool({name:'_inspect',description:'Read this screen',inputSchema:{type:'object',properties:{},additionalProperties:false},
    execute:async()=>reply({token,modelScreen})});
  const provider=fallback?'Polyfill 0.2.2':'Native';
  status.textContent='●  WebMCP · '+provider+'   ·   '+tools.map(t=>t.name).join('   ');
  let directory;
  if(fallback){
    const local=(await context.getTools()).filter(t=>t.origin===location.origin && (!t.window || t.window===window));
    const handles=new Map(local.map(t=>[t.name,t]));
    directory=local.map(({name,inputSchema})=>({name,inputSchema}));
    host.labInvoke=(name,input)=>{
      const tool=handles.get(name);
      if(!tool)throw Error('Unavailable WebMCP tool');
      return context.executeTool(tool,input);
    };
  }
  host.labDocumentReady(JSON.stringify({token,provider,directory}));
}catch{
  status.textContent='WebMCP registration failed. Check Chrome support.';
  host.labDocumentReady?.(JSON.stringify({token,error:true}));
}
