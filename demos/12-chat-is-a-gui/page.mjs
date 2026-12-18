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
try{
  const context=document.modelContext;
  for(const tool of tools){
    await context.registerTool({...tool,execute:async input=>{
      const name=tool.name;
      const button=tool.single?input.button:name;
      const row=rows.get(button);
      if(!row)throw Error('Unavailable button');
      row.classList.add('pressed');
      status.textContent='Selected  ·  '+button+'    '+JSON.stringify(input);
      return JSON.stringify({token,name,args:input});
    }});
  }
  status.textContent='●  WebMCP ready   ·   '+tools.map(t=>t.name).join('   ')+'   ·   controlled by the agent';
  await context.registerTool({name:'_inspect',description:'Read this screen',inputSchema:{type:'object',properties:{},additionalProperties:false},
    execute:async()=>JSON.stringify({token,modelScreen})});
}catch{
  status.textContent='Native WebMCP registration failed. Check Chrome support.';
}
