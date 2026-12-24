// @ts-check
// Evolution on completed shifts, no examples from the comparison runs.
import {writeFile} from 'node:fs/promises';
import {inputs,random,schedule,shift} from './cafe.mjs';
const rand=random(47291);
const noise=()=>rand()+rand()+rand()+rand()-2;
const training=Array.from({length:16},(_,n)=>schedule(7000+n,[10,13,16,11][n%4]));
const width=8;
const init=()=>({hidden:Array.from({length:width},()=>Array.from({length:inputs+1},noise)),output:Array.from({length:width},noise)});
/** @param {import('./cafe.mjs').Policy} net */
function evaluate(net){
  let score=0;
  for(const day of training){
    const s=shift(day,net);
    score+=100*s.served-s.wait*.25;
  }
  return {score,net};
}
let pool=Array.from({length:24},()=>evaluate(init()));
for(let gen=0;gen<32;gen++){
  pool.sort((a,b)=>b.score-a.score);
  const parents=pool.slice(0,4);
  const mutate=(/** @type {number} */ w)=>w+noise()*(.46-.011*gen);
  pool=parents.concat(Array.from({length:20},(_,i)=>{
    const p=parents[i%4].net;
    return evaluate({hidden:p.hidden.map(row=>row.map(mutate)),output:p.output.map(mutate)});
  }));
}
const winner=pool.sort((a,b)=>b.score-a.score)[0];
await writeFile(new URL('./cafe-weights.json',import.meta.url),JSON.stringify(winner.net,(_,v)=>typeof v==='number'?+v.toFixed(8):v)+'\n');
console.log('Training reward',winner.score);
