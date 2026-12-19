// @ts-check
// Local lab only. The static distribution has no network driver.
export async function choose(screen,goal){
  const res=await fetch('/choose',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({screen,goal})});
  if(!res.ok)throw Error('modelError');
  const data=await res.json();
  return data.action;
}
