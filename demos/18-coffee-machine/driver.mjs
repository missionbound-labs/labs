// @ts-check
// Local lab only. The static distribution has no network driver.
/** @param {string} hostname @param {typeof fetch} [request] */
export async function canUseCodex(hostname,request=fetch){
  if(!['localhost','127.0.0.1'].includes(hostname))return false;
  try{
    const res=await request('/capabilities',{
      method:'POST',headers:{'Content-Type':'application/json'},body:'{}',
      mode:'same-origin',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(13000)
    });
    return res.ok&&(await res.json())?.codex===true;
  }catch{return false}
}

export async function choose(screen,goal){
  const res=await fetch('/choose',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({screen,goal})});
  if(!res.ok)throw Error('modelError');
  const data=await res.json();
  return data.action;
}
