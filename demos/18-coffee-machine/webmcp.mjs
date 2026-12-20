// @ts-check
import {complete,orderPage,milkDose} from './machine.mjs';

/** @param {{state:import('./machine.mjs').State,goal:import('./machine.mjs').Order,
 * busy:()=>boolean,apply:(action:string)=>void,now?:()=>number}} machine */
export function cremaTools({state,goal,busy,apply,now=()=>performance.now()}){
  function observe(){
    const screen=orderPage(state,goal);
    const locked=busy();
    return {
      goal:{...goal},state:screen.state,
      actions:locked?[]:screen.actions,
      agentBusy:locked,orderReady:complete(state,goal),
      milkDoseMl:milkDose,
      refreshAfterMs:state.duration?Math.max(1,Math.ceil(state.since+state.duration-now())):0
    };
  }
  const list={
    name:'list_actions',
    description:'Read the simulated Crema coffee machine and the order selected on the page. ml is coffee only, milk adds milkDoseMl. Use only actions listed now. If agentBusy, leave control to the active agent. During heating, pouring or frothing wait refreshAfterMs before reading again. Stop when orderReady unless asked to serve.',
    inputSchema:{type:'object',properties:{},additionalProperties:false},
    annotations:{readOnlyHint:true},
    async execute(){return observe()}
  };
  const act={
    name:'execute',
    description:'Perform one simulated Crema action from list_actions for the current order. Returns the updated state and choices. A rejected move has ok=false and makes no change. No real payment, coffee or model call.',
    inputSchema:{type:'object',properties:{action:{type:'string',description:'One exact ID from actions, for example power_on.'}},required:['action'],additionalProperties:false},
    /** @param {unknown} input */
    async execute(input){
      const current=observe();
      if(current.agentBusy)return {...current,ok:false,error:'agent_busy'};
      if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==1||
        !Object.hasOwn(input,'action')||!('action' in input)||typeof input.action!=='string'){
        return {...current,ok:false,error:'invalid_input'};
      }
      const id=input.action;
      // No await between checking the current order and the shared machine transition.
      if(!current.actions.includes(id))return {...current,ok:false,error:'unavailable'};
      apply(id);
      return {...observe(),ok:true,action:id};
    }
  };
  return {list,act,observe};
}

/** Register the pair together. Roll back the first registration if the second fails.
 * @param {any} context @param {ReturnType<typeof cremaTools>} tools */
export async function registerCrema(context,{list,act}){
  if(typeof context?.registerTool!=='function')return 'localOnly';
  const controller=new AbortController();
  try{
    await context.registerTool(list,{signal:controller.signal});
    await context.registerTool(act,{signal:controller.signal});
    return 'nativeTools';
  }catch{
    controller.abort();
    return 'toolError';
  }
}
