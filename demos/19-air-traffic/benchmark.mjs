// @ts-check
import {say} from './lang.mjs';
import model from './policy.json' with {type:'json'};
import {makeShift,replay,oldest,lookahead,neural,audit,horizon,uniform,best} from './capacity.mjs';
import {rules} from './scorecard.mjs';
import {rng} from './world.mjs';
export const controllers=(data=model)=>[oldest,lookahead,neural(data.initial),neural(data.weights),uniform,rules];
export const policies=controllers();
export const names=[say('In order','По очереди'),say('Look-ahead','С прогнозом'),say('Network before training','Сеть до обучения'),say('Network after RL','Сеть после RL'),say('Random choice','Случайный выбор'),say('Six rules','Шесть правил')];
export const testSeeds=Array.from({length:100},(_,i)=>300000+i);
// Separate range from training, validation, the 100 replays and --extra.
const fresh=rng(781246);
export const freshSeeds=Array.from({length:1000},()=>4100000000+Math.floor(fresh()*100000000));
/** @param {number} seed */
export function measure(seed,players=policies){
  const day=makeShift(seed);
  return players.map((p,i)=>{
    let decisions=0,matches=0;
    // Compare on the teacher's states, even after the independent runs diverge.
    const s=replay(day,p,i===3?(list,k)=>{
      if(list.length<2)return;
      decisions++;matches+=Number(k===best(list,rules));
    }:undefined);
    const waits=[...s.flights.map(f=>f.start-f.at),...s.queue.map(f=>horizon-f.at)];
    return {exits:s.flights.length,violations:audit(s,day),wait:waits.reduce((a,b)=>a+b,0)/waits.length,maxWait:Math.max(...waits),decisions,matches};
  });
}
/** @param {ReturnType<typeof measure>[]} rows */
export function fidelity(rows){
  const matches=rows.reduce((sum,row)=>sum+row[3].matches,0);
  const choices=rows.reduce((sum,row)=>sum+row[3].decisions,0);
  return {matches,choices,percent:100*matches/choices};
}
/** @param {ReturnType<typeof measure>[]} rows */
export function summarize(rows){
  return names.map((name,i)=>{
    const n=rows.length;
    const deltas=rows.map(r=>r[3].exits-r[i].exits);
    const delta=deltas.reduce((a,b)=>a+b,0)/n;
    const se=Math.sqrt(deltas.reduce((a,b)=>a+(b-delta)**2,0)/(n*(n-1)));
    return {name,mean:rows.reduce((v,r)=>v+r[i].exits,0)/n,
      violations:rows.reduce((v,r)=>v+r[i].violations,0),
      wait:rows.reduce((v,r)=>v+r[i].wait,0)/n,
      maxWait:rows.reduce((v,r)=>v+r[i].maxWait,0)/n,
      wins:deltas.filter(d=>d>0).length,ties:deltas.filter(d=>d===0).length,losses:deltas.filter(d=>d<0).length,
      delta,se};
  });
}
