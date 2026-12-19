// @ts-check
import {complete,doses,milkDose} from './machine.mjs';

/** @typedef {ReturnType<typeof import('./machine.mjs').page>} Screen */
/** @typedef {import('./machine.mjs').Order} Order */
/** @typedef {{hidden:number[][], output:number[]}} Network */
const families=['power_on','power_off','fill_water','add_beans','place_cup','remove_cup',
  'serve','brew','milk','refill','size','strength'];
export const inputCount=9+families.length+1;

// Encode each offered action separately so new volumes do not need new output neurons.
// The features carry observations and comparisons, never the teacher's priority order.
/** @param {Screen} screen @param {Order} goal */
export function encode({state:s,actions},goal){
  const milk=goal.milk??'none';
  const context=[s.on,s.cup==='full',s.cup==='absent',s.water>=goal.ml,
    s.beans>=doses[goal.strength-1],s.milk===milk,milk==='none'||s.tanks[milk]>=milkDose,
    s.ml===goal.ml,s.strength===goal.strength].map(Number);
  const targets=['milk_'+milk,'refill_'+milk,'size_'+goal.ml,'strength_'+goal.strength];
  return actions.map(id=>{
    const family=families.findIndex(f=>id===f||id.startsWith(f+'_'));
    if(family<0)throw Error('Unknown action family');
    const x=context.concat(Array(families.length).fill(0),Number(targets.includes(id)));
    x[context.length+family]=1;
    return x;
  });
}

/** @param {Network} net @param {number[]} x */
export function forward(net,x){
  let score=0;
  const activations=net.hidden.map((row,j)=>{
    let sum=row[inputCount]; // bias
    for(let i=0;i<inputCount;i++)sum+=row[i]*x[i];
    const h=Math.tanh(sum);
    score+=net.output[j]*h;
    return h;
  });
  return {score,activations};
}

/** @param {Network} net @param {Screen} screen @param {Order} goal */
export function rank(net,screen,goal){
  if(complete(screen.state,goal)||screen.state.phase==='heating')return [];
  const rows=encode(screen,goal).map((x,i)=>({id:screen.actions[i],score:forward(net,x).score}));
  if(rows.some(r=>!Number.isFinite(r.score)))throw Error('Invalid network output');
  return rows.sort((a,b)=>b.score-a.score);
}
