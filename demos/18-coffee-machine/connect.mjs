// @ts-check
import {sizes,milkTypes} from './machine.mjs';

export const siteOrigin='https://missionboundlabs.com';
export const helperPort=8518;
const helper='http://127.0.0.1:'+helperPort;

/** Only the optional status resource is readable by the site. No cross-origin commands.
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
    return data.crema===1&&data.codex===true;
  }catch{return false}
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

1. Check Git, Node.js 22+, npm, Codex CLI and loopback port 8518. If a prerequisite is missing, explain and ask before installing it from an official source. Never stop an existing process without asking. If the Crema helper is already running, reuse it and check sign-in instead of cloning again.
2. Use a fresh folder. If crema-labs exists, pick a new directory name. Inspect scripts before running them.
   git clone --depth 1 https://github.com/missionbound-labs/labs.git crema-labs
   cd crema-labs
   npm ci --ignore-scripts --no-audit --no-fund
   node --test demos/18-coffee-machine/test.mjs
3. Check codex login status. If needed, start codex login and let me sign in with ChatGPT myself. Verify the CLI reports ChatGPT sign-in. Never ask for keys, tokens or sign-in codes. Do not run a model turn or place an order.
4. Run npm run lab:18 -- --connect and keep it running on 127.0.0.1:8518 only. This opts into sharing a yes/no readiness flag with https://missionboundlabs.com. Do not publish a tunnel, change browser security, or expose the CLI endpoint.
5. Verify the local page loads and GET /crema-status with Origin https://missionboundlabs.com reports crema=1 and codex=true. Tell me to return to the Crema tab and allow local access if prompted. If needed, click Codex · LLM again. I will open the recipe and confirm it locally myself. If my browser blocks discovery, give me http://127.0.0.1:8518/ instead. Explain how to stop the server with Ctrl+C.`;
