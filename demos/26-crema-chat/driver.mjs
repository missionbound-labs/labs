// @ts-check
// Local lab only. The site build replaces this file: a public page has no way to a model.
/** @typedef {{reply:string,rows:import('./chat.mjs').Row[],goal:import('./chat.mjs').Goal|null,extra:boolean}} Wish */

/** @param {string} path @param {object} body @param {AbortSignal} signal */
async function post(path,body,signal){
  /** @type {Response} */
  let res;
  try{
    res=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),
      mode:'same-origin',redirect:'error',cache:'no-store',signal});
  }catch{throw Error('err_server')}
  const data=await res.json().catch(()=>({}));
  if(!res.ok)throw Error('err_'+(typeof data.error==='string'?data.error:'failed'));
  return data;
}
/** @returns {Promise<{codex:boolean,why?:string}>} */
export const canUseCodex=()=>post('/capabilities',{},AbortSignal.timeout(20000))
  .then(d=>({codex:d.codex===true,why:'err_'+(d.why??'failed')}),e=>({codex:false,why:e.message}));

/** @type {((request:{text:string,earlier:string[],last:object|null},signal:AbortSignal)=>Promise<Wish>)|null} */
export const readOrder=(request,signal)=>post('/order',request,signal);

/** @type {((request:{state:object,goal:object,refused:string[],lang:string},signal:AbortSignal)=>Promise<{action:string,why:string,allowed:boolean}>)|null} */
export const chooseMove=(request,signal)=>post('/move',request,signal);
