// @ts-check
import {randomUUID} from 'node:crypto';
import {initial, sizes, milkTypes, milkCapacity, milkDose, orderPage, complete, execute, update} from './machine.mjs';

// Accept only idle, typed snapshots. Never forward website text or action lists to the CLI.
function fields(value,keys){
  return value&&typeof value==='object'&&!Array.isArray(value)&&
    Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k));
}
function recipe(value){
  return sizes.includes(value.ml)&&[1,2,3].includes(value.strength)&&milkTypes.includes(value.milk);
}
const amount=(n,max)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
function valid({goal,state:s}){
  return fields(goal,['ml','strength','milk'])&&recipe(goal)&&
    fields(s,['on','phase','water','beans','cup','ml','strength','milk','tanks','served'])&&recipe(s)&&
    typeof s.on==='boolean'&&s.phase===(s.on?'ready':'off')&&['absent','empty','full'].includes(s.cup)&&
    amount(s.water,300)&&amount(s.beans,50)&&amount(s.served,Number.MAX_SAFE_INTEGER)&&
    fields(s.tanks,milkTypes.slice(1))&&Object.values(s.tanks).every(n=>amount(n,milkCapacity)&&n%milkDose===0)&&
    !complete(s,goal);
}

/** One active website order per adapter. Each step consumes its ticket before invoking the model.
 * @param {(screen:ReturnType<typeof orderPage>,goal:import('./machine.mjs').Order)=>Promise<string>} choose
 * @param {()=>number} [now] */
export function websiteOrders(choose,now=Date.now){
  /** @type {{state:ReturnType<typeof initial>,goal:import('./machine.mjs').Order,token:string,left:number,expires:number}|undefined} */
  let active;
  return {
    start(data){
      if(!fields(data,['goal','state'])||!valid(data))return null;
      active={state:{...initial(),...data.state},goal:data.goal,token:randomUUID(),left:6,expires:now()+600000};
      return {token:active.token};
    },
    async step(data){
      const order=active;
      if(!order||!fields(data,['token'])||data.token!==order.token||now()>=order.expires)return null;
      active=undefined;
      const {state,goal}=order;
      const screen=orderPage(state,goal);
      const id=await choose(screen,goal);
      if(!screen.actions.includes(id))throw Error('Invalid action');
      execute(state,id,0);
      // The browser animates the wait and requests the next step only after it finishes.
      while(state.duration)update(state,state.since+state.duration);
      if(--order.left>0&&!complete(state,goal)&&now()<order.expires){
        order.token=randomUUID();
        active=order;
      }
      return {action:id,token:active?.token??null};
    }
  };
}
