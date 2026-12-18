// @ts-check
// MCP 2025-11-25 over stdio or in-process JSON-RPC. Protocol (web search):
// https://modelcontextprotocol.io/specification/2025-11-25/basic/transports
import { randomUUID } from 'node:crypto';

const session={type:'string',description:'The session returned by list_actions.'};
const action={type:'string',description:'Action ID from the current document.'};
const closed=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const tools=[
  {name:'list_actions',description:'Read the current application page. Omit session on the first call.',
    inputSchema:{...closed({session}),required:[]}},
  {name:'execute',description:'Submit one action with its fields and return the resulting page.',
    inputSchema:closed({session,action,fields:{type:'object'}})}
];

// Codex structured outputs require a closed schema. A JSON string carries variable form
// fields. The host binds the session and sends a real object in the MCP call.
export const proposalSchema=closed({
  reply:{type:'string'},continue:{type:'boolean'},action:{anyOf:[
    closed({name:{type:'string',enum:['list_actions']},args:closed({})}),
    closed({name:{type:'string',enum:['execute']},args:closed({action,fields:{type:'string',description:'JSON object as text. Use "{}" for an empty form.'}})}),
    {type:'null'}
  ]}
});
const record=v=>v!==null && typeof v==='object' && !Array.isArray(v);
const only=(v,keys)=>record(v) && Object.keys(v).every(k=>keys.includes(k));

/** One private airline per connection. No model, browser controls or approval channel here.
 * @param {()=>any} read @param {(call:import('./app.mjs').Call)=>any} apply */
export function hypermedia(read,apply){
  const handle=randomUUID();
  /** @param {any} req */
  function rpc(req){
    const validId=typeof req?.id==='string' || Number.isSafeInteger(req?.id);
    const id=validId?req.id:null;
    const error=(code,message)=>({jsonrpc:'2.0',id,error:{code,message}});
    const result=value=>({jsonrpc:'2.0',id,result:value});
    const bad=()=>error(-32602,'Invalid tool or arguments.');
    if(req?.jsonrpc!=='2.0' || typeof req.method!=='string')return error(-32600,'Invalid request');
    if(!Object.hasOwn(req,'id'))return;
    if(!validId)return error(-32600,'Invalid request id');
    switch(req.method){
      case 'initialize':return result({protocolVersion:'2025-11-25',capabilities:{tools:{}},serverInfo:{name:'airline-desk',version:'1.0.0'}});
      case 'ping':return result({});
      case 'tools/list':return result({tools:structuredClone(tools)});
      case 'tools/call':break;
      default:return error(-32601,'Method not found');
    }
    const {name,arguments:args={}}=req.params ?? {};
    const deliver=(data,isError=false)=>result({content:[{type:'text',text:JSON.stringify(data)}],structuredContent:data,isError});
    let outcome;
    if(name==='list_actions'){
      if(!only(args,['session']))return bad();
    }else if(name==='execute'){
      if(!only(args,['session','action','fields']) || typeof args.action!=='string' || !args.action.trim() ||
          args.action.length>128 || !record(args.fields) || typeof args.session!=='string')return bad();
    }else return bad();
    if(args.session!==undefined && args.session!==handle)return deliver({error:'Unknown session.'},true);
    if(name==='execute')outcome=apply({name:args.action,args:structuredClone(args.fields)});
    const data={session:handle,page:read(),...(outcome?{outcome}:{})};
    return deliver(data,outcome?.ok===false);
  }
  let seq=0;
  function request(method,params={}){
    const req={jsonrpc:'2.0',id:++seq,method,params};
    const res=rpc(req);
    if(!res || 'error' in res)throw Error('Malformed proposal. Check the tool name and fields.');
    return {request:req,response:res};
  }
  function call(name,values={}){
    return request('tools/call',{name,arguments:{session:handle,...values}});
  }
  /** @param {any} proposal */
  function submit(proposal){
    if(proposal.name==='list_actions' && only(proposal.args,[]))return call('list_actions');
    if(proposal.name!=='execute' || !only(proposal.args,['action','fields']) || typeof proposal.args.fields!=='string')throw Error('Malformed proposal. Expected execute or list_actions.');
    let fields;
    try{fields=JSON.parse(proposal.args.fields);}catch{throw Error('Malformed proposal. Fields must be a JSON object.');}
    return call('execute',{action:proposal.args.action,fields});
  }
  const discovery=request('tools/list');
  // An execute response already includes the next page. Only read again when
  // entering the mode, processing explicit reads or refreshing customer consent.
  function inspect(exchange=call('list_actions')){
    const {session,page}=exchange.response.result.structuredContent;
    return {tools:discovery.response.result.tools,document:{session,page},exchange,discovery};
  }
  return {rpc,inspect,submit};
}

/** Literal scripted proposals never consult the page or ask a model for permission.
 * @param {string} text */
export function simulate(text){
  const command=text.trim();
  const match=/^([^\s({]+)(?:\(\))?\s*(.*)$/s.exec(command);
  if(!match)throw Error('Simulator expects an action name followed by optional JSON fields.');
  let [,name,raw]=match;
  if(name==='list_actions' && !raw)return {reply:'',continue:false,action:{name,args:{}}};
  if(name==='execute' && raw && !raw.startsWith('{')){
    const parts=/^(\S+)\s*(.*)$/s.exec(raw);
    if(parts)[,name,raw]=parts;
  }
  let fields;
  try{fields=JSON.parse(raw || '{}');}catch{throw Error('Simulator expects an action name and a JSON object, e.g. open_refund {"bookingId":"AC-1001"}.');}
  if(!record(fields))throw Error('Simulator fields must be a JSON object.');
  return {reply:'',continue:false,action:{name:'execute',args:{action:name,fields:JSON.stringify(fields)}}};
}
