// @ts-check
import {complete,orderPage,milkDose,milkTypes,sizes,doses} from './machine.mjs';
const strengths=doses.map((_,i)=>i+1);
const polyfills=new WeakSet();

/** Page-only subset used by Crema. Never replace the browser's document.modelContext.
 * @param {string} origin */
export function pagePolyfill(origin){
  const entries=new Map();
  const context={
    /** @param {any} tool @param {{signal?:AbortSignal}} [options] */
    async registerTool(tool,{signal}={}){
      if(signal?.aborted)return;
      if(entries.has(tool.name))throw Error('Duplicate tool');
      const {execute,...spec}=tool;
      const entry=Object.freeze({...structuredClone(spec),origin});
      entries.set(tool.name,{entry,execute});
      signal?.addEventListener('abort',()=>entries.delete(tool.name),{once:true});
    },
    async getTools(){return Array.from(entries.values(),item=>item.entry)},
    /** @param {{name:string}} entry @param {object} [input] */
    async executeTool(entry,input={}){
      const item=entries.get(entry.name);
      if(!item||item.entry!==entry)throw Error('Unknown tool');
      return JSON.stringify(await item.execute(structuredClone(input)));
    }
  };
  polyfills.add(context);
  return context;
}

/** @param {{state:import('./machine.mjs').State,goal:import('./machine.mjs').Order,
 * busy:()=>boolean,apply:(action:string)=>void,now?:()=>number,
 * report?:(name:string,output:any)=>void}} machine */
export function cremaTools({state,goal,busy,apply,now=()=>performance.now(),report=()=>{}}){
  // A delayed browser callback must not act after takeover or during another order.
  const turn={type:'string',description:'Reserved for the page driver. External callers omit this field.'};
  /** @type {{id:string,action?:string}|undefined} */
  let pending;
  function cancel(){pending=undefined}
  function observe(owner=false){
    const screen=orderPage(state,goal);
    const locked=busy()&&!owner;
    return {
      goal:{...goal},state:screen.state,
      actions:locked?[]:screen.actions,
      agentBusy:locked,orderReady:complete(state,goal),
      milkDoseMl:milkDose,
      refreshAfterMs:state.duration?Math.max(1,Math.ceil(state.since+state.duration-now())):0
    };
  }
  /** @param {unknown} input @param {string} [action] */
  function claim(input,action){
    if(!pending||!busy()||!input||typeof input!=='object'||!('turn' in input)||
       input.turn!==pending.id||action!==pending.action)return false;
    cancel();
    return true;
  }
  const set={
    name:'set_order',
    description:'For a new drink call set_order first, then follow list_actions and execute one listed action at a time. This selects a simulated order without brewing. For relative requests read the current goal first. Never substitute unsupported ingredients or sizes.',
    inputSchema:{type:'object',properties:{
      ml:{type:'integer',enum:sizes,description:'Coffee only, before any milk.'},
      strength:{type:'integer',enum:strengths,description:'1 mild, 2 medium, 3 strong.'},
      milk:{type:'string',enum:milkTypes,description:'Dairy is cow’s milk. Choose none for black coffee.'}
    },required:['ml','strength','milk'],additionalProperties:false},
    /** @param {unknown} input */
    async execute(input){
      /** @param {string} [error] */
      const finish=error=>{
        const result={...observe(),ok:!error,...(error?{error}:{})};
        report('set_order',result);
        return result;
      };
      if(busy())return finish('agent_busy');
      if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==3||
        !['ml','strength','milk'].every(key=>Object.hasOwn(input,key))){
        return finish('invalid_input: provide only ml, strength and milk');
      }
      const {ml,strength,milk}=/** @type {Required<import('./machine.mjs').Order>} */(input);
      if(!sizes.includes(ml)||!strengths.includes(strength)||!milkTypes.includes(milk)){
        return finish(`Choose ml from ${sizes.join(', ')}, strength from ${strengths.join(', ')} and milk from ${milkTypes.join(', ')}.`);
      }
      if(['heating','pouring','frothing'].includes(state.phase))return finish(`Machine is ${state.phase}. Wait refreshAfterMs and try again.`);
      if(state.cup==='full')return finish('Cup full. Use execute with serve before setting another order.');
      Object.assign(goal,{ml,strength,milk});
      return finish();
    }
  };
  const list={
    name:'list_actions',
    description:'Read the simulated Crema coffee machine and the order selected on the page. ml is coffee only, milk adds milkDoseMl. Use only actions listed now. If agentBusy, leave control to the active agent. During heating, pouring or frothing wait refreshAfterMs before reading again. Stop when orderReady unless asked to serve.',
    inputSchema:{type:'object',properties:{turn},additionalProperties:false},
    annotations:{readOnlyHint:true},
    async execute(input={}){
      const view=observe(claim(input));
      report('list_actions',view);
      return view;
    }
  };
  const act={
    name:'execute',
    description:'Perform one simulated Crema action from list_actions for the current order. Returns the updated state and choices. A rejected move has ok=false and makes no change. No real payment, coffee or model call.',
    inputSchema:{type:'object',properties:{action:{type:'string',description:'One exact ID from actions, for example power_on.'},turn},required:['action'],additionalProperties:false},
    /** @param {unknown} input */
    async execute(input){
      const owner=!!input&&typeof input==='object'&&'action' in input&&
        typeof input.action==='string'&&claim(input,input.action);
      const current=observe(owner);
      /** @param {string} error */
      const reject=error=>{
        const result={...current,ok:false,error};
        report('execute',result);
        return result;
      };
      if(current.agentBusy)return reject('agent_busy');
      if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==(owner?2:1)||
        !Object.hasOwn(input,'action')||!('action' in input)||typeof input.action!=='string'){
        return reject('invalid_input');
      }
      const id=input.action;
      // No await between checking the current order and the shared machine transition.
      if(!current.actions.includes(id))return reject('unavailable');
      apply(id);
      const result={...observe(owner),ok:true,action:id};
      report('execute',result);
      return result;
    }
  };
  /** Run through the browser even for an in-page actor. Never retry a write locally.
   * @param {any} context @param {string} origin @param {string} [action] @param {boolean} [delegated] */
  async function invoke(context,origin,action,delegated=false){
    const name=action===undefined?list.name:act.name;
    const ticket=delegated?{id:crypto.randomUUID(),action}:undefined;
    if(ticket)pending=ticket;
    try{
      const registered=await context.getTools();
      const entry=registered.find(tool=>tool.name===name&&tool.origin===origin);
      if(!entry||(ticket&&pending!==ticket))throw Error('tool unavailable');
      const input=action===undefined?{}:{action};
      const result=await context.executeTool(entry,ticket?{...input,turn:ticket.id}:input);
      const output=typeof result==='string'?JSON.parse(result):result;
      if(!Array.isArray(output?.actions)||(action!==undefined&&(!output.ok||output.action!==action)))throw Error('tool rejected');
      return output;
    }finally{if(pending===ticket)cancel()}
  }
  return {list,act,set,observe,invoke,cancel};
}

/** Roll back all registrations if any tool fails.
 * @param {any} context @param {ReturnType<typeof cremaTools>} tools */
export async function registerCrema(context,{list,act,set}){
  if(typeof context?.registerTool!=='function')return 'localOnly';
  const controller=new AbortController();
  try{
    await context.registerTool(list,{signal:controller.signal});
    await context.registerTool(act,{signal:controller.signal});
    await context.registerTool(set,{signal:controller.signal});
    return polyfills.has(context)?'polyfillTools':'nativeTools';
  }catch{
    controller.abort();
    return 'toolError';
  }
}
