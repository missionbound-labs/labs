// @ts-check
import {sizes,milkTypes} from './machine.mjs';

export const siteOrigin='https://missionboundlabs.com';
export const helperPort=8518;
const helper='http://127.0.0.1:'+helperPort;

/** Discovery by itself grants no access to orders.
 * @param {boolean} enabled @param {string|undefined} origin @param {string} path */
export function allowDiscovery(enabled,origin,path){
  return enabled&&origin===siteOrigin&&path==='/crema-status';
}

/** @param {typeof fetch} [request] */
export async function discover(request=fetch){
  try{
    const res=await request(helper+'/crema-status',{
      cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(14000)
    });
    if(!res.ok)return false;
    const data=await res.json();
    if(data.crema!==1||data.codex!==true)return false;
    return data.orders===true?'direct':'legacy';
  }catch{return false}
}

/** A single confirmed website order. Tickets live only in this closure.
 * @param {typeof fetch} [request] */
export function websiteDriver(request=fetch){
  const controller=new AbortController();
  let started=false,token=null;
  async function post(path,body){
    const res=await request(helper+path,{
      method:'POST',mode:'cors',headers:{'Content-Type':'application/json'},
      credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',
      signal:AbortSignal.any([controller.signal,AbortSignal.timeout(115000)]),
      body:JSON.stringify(body)
    });
    if(!res.ok)throw Error('modelError');
    return res.json();
  }
  return {
    stop(){controller.abort();token=null},
    async choose(screen,goal){
      if(!started){
        started=true;
        const order=await post('/crema-order',{state:screen.state,goal});
        token=order.token;
      }
      if(!token||controller.signal.aborted)throw Error('modelError');
      const current=token;
      token=null;
      const reply=await post('/crema-step',{token:current});
      token=reply.token;
      return reply.action;
    }
  };
}

/** @param {string} lang @param {{ml:number,strength:number,milk:string}} goal */
export function localLink(lang,goal){
  const url=new URL(helper);
  url.search=new URLSearchParams({lang,coffee:String(goal.ml),strength:String(goal.strength),milk:goal.milk}).toString();
  return url.href;
}

/** Only transfer a recipe. Never accept a command, model prompt, or auto-start flag.
 * @param {URLSearchParams} params */
export function readRecipe(params){
  const ml=Number(params.get('coffee')),strength=Number(params.get('strength')),milk=params.get('milk');
  if(!sizes.includes(ml)||![1,2,3].includes(strength)||!milk||!milkTypes.includes(milk))return null;
  return {ml,strength,milk};
}

export const setupPrompt=`Set up Crema, Demo 18 from Mission Bound Labs, on the computer running my browser. Reply in my language.

1. Check Git, Node.js 22+, npm, Codex CLI and loopback port 8518. Ask before installing missing prerequisites, signing in or stopping an existing process. Reuse a running Crema helper if it supports direct orders. For an older helper, explain the upgrade and ask before restarting.
2. Use a fresh folder. If crema-labs exists, pick a new directory name. Inspect scripts before running them.
   git clone --depth 1 https://github.com/missionbound-labs/labs.git crema-labs
   cd crema-labs
   npm ci --ignore-scripts --no-audit --no-fund
   node --test demos/18-coffee-machine/test.mjs
3. Check codex login status. If needed, start codex login and let me sign in with ChatGPT myself. Verify the CLI reports ChatGPT sign-in. Never ask for keys, tokens or sign-in codes. Do not run a model turn or place an order.
4. Explain that https://missionboundlabs.com will be trusted to start coffee orders using my subscription (up to six Codex requests per order while running). Ask for my approval, then run npm run lab:18 -- --connect --orders on 127.0.0.1:8518 and keep it running. Never publish a tunnel, change browser security, or expose the CLI endpoint.
5. Verify GET /crema-status with Origin https://missionboundlabs.com reports crema=1, codex=true and orders=true. Tell me to return to the same Crema tab and allow local access if prompted. I will select Codex and confirm the order there myself. Explain how to stop the server with Ctrl+C.`;
