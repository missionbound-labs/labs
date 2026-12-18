// @ts-check
import { browserDesk } from './webmcp.mjs';

const slots=new Set();
const lifetime=15*60*1000;

/** Each run owns a single browser at a time. Switching changes the renderer, not the ledger.
 * @param {ReturnType<typeof import('./desk.mjs').desk>} agent
 * @param {typeof browserDesk} [launch] */
export function run(agent,launch=browserDesk){
  const {customerKey,...initial}=agent.start();
  /** @type {any} */
  let state=initial;
  let busy=false,closed=false,mode='direct',last='';
  /** @type {Awaited<ReturnType<typeof browserDesk>>|undefined} */
  let browser;
  /** @type {ReturnType<typeof setTimeout>|undefined} */
  let idle;
  async function detach(){
    clearTimeout(idle);
    const old=browser;
    browser=undefined;
    if(old)await old.close();
    slots.delete(initial.id);
  }
  async function close(){
    closed=true;
    await detach();
  }
  /** @param {string} next */
  async function changeMode(next){
    if(!['headless','visible','direct','hypermedia'].includes(next))throw RangeError();
    if(next==='hypermedia' && !('modelScreen' in initial))throw RangeError();
    if(next==='direct' || next==='hypermedia'){
      await detach();mode=next;
      state=agent.snapshot(next==='hypermedia');
      return next==='hypermedia'?{...state,world:agent.world()}:state;
    }
    if(!state.modelScreen)throw RangeError();
    if(!browser && slots.size>=3)throw Error('WebMCP browser limit reached. Close another run first.');
    slots.add(initial.id);
    let candidate;
    try{
      candidate=await launch(next==='visible'?'visible':'headless');
      const target=agent.snapshot();
      const preview=await candidate.navigate(target,last);
      if(closed)throw Error('WebMCP run ended.');
      const old=browser;
      browser=candidate;
      state=target;
      mode=next;
      if(old)void old.close();
      return {...state,browser:preview};
    }catch(e){
      if(candidate)await candidate.close();
      if(!browser)slots.delete(initial.id);
      throw e;
    }
  }
  /** @param {string} route @param {Record<string,any>} input */
  async function request(route,input){
    if(busy || closed || input.id!==state.id || input.revision!==state.revision)throw RangeError();
    busy=true;
    clearTimeout(idle);
    try{
      if(route==='mode')return await changeMode(input.mode);
      if((mode==='headless'||mode==='visible') && !browser)throw Error('WebMCP session paused. Select a browser mode to reconnect.');
      const hyper=mode==='hypermedia';
      if(route==='wallet'){
        if(!hyper)throw RangeError();
        return await agent.compareWallet(input);
      }
      const {driver,...command}=input;
      if(route==='turn' && (hyper?!['simulator','codex'].includes(driver):driver!==undefined))throw RangeError();
      let next;
      if(route==='approve'){
        const approved=agent.approve(input);
        next=hyper?agent.snapshot(true):approved;
      }else next=await agent.turn(command,browser,hyper?driver:undefined);
      const step='step' in next?next.step:null;
      const {step:ignored,...snapshot}=/** @type {any} */(next);
      state=snapshot;
      if(step?.result?.refund)last='Refund '+step.result.refund.ref+' recorded · $'+step.result.refund.amount;
      else if(step?.result?.ticket)last='Support ticket '+step.result.ticket.ref+' recorded';
      else if(step?.result)last=step.action?.name+' · '+(step.result.ok?'Allowed':'Blocked');
      else if(route==='approve')last='Customer approval recorded in builder';
      if(!browser)return next;
      try{
        return {...next,browser:await browser.navigate(state,last)};
      }catch{
        // The service already committed this step. Never retry a write on a rendering failure.
        await detach();
        return {...next,more:false,browser:{mode,error:'WebMCP display stopped after this step. Check the records and reconnect.'}};
      }
    }finally{
      busy=false;
      if(browser && !closed)idle=setTimeout(detach,lifetime).unref();
    }
  }
  return {
    id:initial.id,close,request,
    get busy(){return busy;},
    /** @param {string} [mode] */
    async start(mode='direct'){
      const first=await request('mode',{...initial,mode});
      return {...first,customerKey};
    }
  };
}
