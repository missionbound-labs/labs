// @ts-check
import {rng,closest,duration} from './world.mjs';
/** @typedef {import('./world.mjs').Flight} Flight */
/** @typedef {import('./world.mjs').Storm} Storm */
/** @typedef {ReturnType<typeof makeShift>} Shift */
/** @typedef {{now:number,flights:Flight[],queue:Flight[],arrived:number,blocked:Int32Array,events:Decision[]}} Run */
/** @typedef {{t:number,path?:Flight,count:number,loss:number,waiting:number}} Decision */
/** @typedef {{path:Flight,type:number,x:number[],loss:number}} Action */
/** @typedef {{score:(a:Action)=>number}} Policy */
/** @typedef {Policy | {random:true}} Controller */
export const horizon=180, step=3, last=horizon-duration, windowSize=6;
export const inputs=10,hidden=8,params=(inputs+2)*hidden;
const slots=last/step+1;
const order=[1,0,2];
/** @param {Flight} f */
function key(f){return (f.entry+(f.east?3:0))*3+f.lane}
const shapes=Array.from({length:18},(_,i)=>{
  const entry=Math.floor(i/3)%3;
  return {id:'shape',entry,exit:2-entry,lane:i%3,start:0,at:0,east:i>=9};
});
// All encounters are invariant under a common time translation.
// Each mask marks the forbidden shapes for a given future departure slot.
const masks=shapes.map(a=>Int32Array.from({length:duration/step+1},(_,d)=>
  shapes.reduce((m,b,i)=>closest(a,{...b,start:d*step}).unsafe?m|(1<<i):m,0)));

/** @param {number} seed */
export function makeShift(seed){
  const random=rng(seed);
  const tickets=Array.from({length:60},(_,i)=>{
    const entry=Math.floor(random()*3);
    const at=i<6?0:Math.floor((i-6)*.87)*step;
    return {id:'M'+(101+i),entry,exit:2-entry,east:random()<.5,at,start:0,lane:1};
  });
  const storms=[30,93].map(lo=>{
    const from=lo+Math.floor(random()*14);
    return {x:140+random()*380,y:55+random()*190,r:46+random()*17,from,to:from+25+Math.floor(random()*16)};
  });
  const blocked=Int32Array.from({length:slots},(_,d)=>shapes.reduce((m,b,i)=>
    storms.some(st=>closest({...b,start:d*step},st).unsafe)?m|(1<<i):m,0));
  return {seed,tickets,storms,blocked};
}
/** @param {Shift} day @returns {Run} */
export function start(day){
  return {now:0,flights:[],queue:[],arrived:0,blocked:day.blocked.slice(),events:[]};
}
/** @param {Run} s @param {Shift} day */
export function arrivals(s,day){
  while(s.arrived<day.tickets.length&&day.tickets[s.arrived].at<=s.now)s.queue.push(day.tickets[s.arrived++]);
}
const pop=[0,1,1,2,1,2,2,3];
/** @param {Run} s @returns {Action[]} */
export function available(s){
  const t=s.now/step;
  if(t>=slots)return [];
  const n=Math.min(windowSize,s.queue.length),actions=[];
  for(let i=0;i<n;i++){
    const f=s.queue[i],base=key(f)-f.lane;
    for(const lane of order){
      const type=base+lane;
      if(s.blocked[t]&(1<<type))continue;
      let loss=0,soon=0,shut=0,same=0;
      // Only already waiting flights are considered. Count feasible options
      // removed by this candidate for each of the next three decision slots.
      for(let j=0;j<n;j++){
        if(i===j)continue;
        const other=s.queue[j],offset=key(other)-other.lane;
        same+=Number(other.east===f.east);
        for(let d=1;d<=3&&t+d<slots;d++){
          const open=(~s.blocked[t+d]>>offset)&7;
          const lost=open&(masks[type][d]>>offset);
          loss+=pop[lost];
          if(d===1)soon+=pop[lost];
          if(open&&lost===open)shut++;
        }
      }
      const x=[(s.now-f.at)/60,i/windowSize,Number(lane===1),Number(f.entry===1),
        Math.abs(f.entry-lane)/2,same/5,loss/15,soon/5,shut/5,pop[(~s.blocked[t]>>base)&7]/3];
      actions.push({path:{...f,lane,start:s.now},type,x,loss});
    }
  }
  return actions;
}
/** Execute a canonical action only after a fresh continuous check.
 * @param {Run} s @param {Shift} day @param {Flight} f */
export function release(s,day,f){
  const i=s.queue.findIndex(q=>q.id===f.id);
  if(i<0||i>=windowSize||!order.includes(f.lane)||s.now>last||f.start!==s.now||s.now%step!==0||
    s.flights.at(-1)?.start===s.now)throw Error('Invalid slot or request');
  const path={...s.queue[i],lane:f.lane,start:s.now};
  if(path.at>s.now||day.storms.some(st=>closest(path,st).unsafe)||
    s.flights.some(b=>b.start+duration>=s.now&&closest(path,b).unsafe))throw Error('Blocked by kernel');
  s.queue.splice(i,1);
  s.flights.push(path);
  const t=s.now/step,mask=masks[key(path)];
  for(let d=1;d<mask.length&&t+d<slots;d++)s.blocked[t+d]|=mask[d];
}
/** Higher scores win. Stable ties prefer older requests then center, north, south.
 * @param {Action[]} list @param {Policy} policy */
export function best(list,policy){
  let top=-Infinity,index=0;
  for(let i=0;i<list.length;i++){
    const value=policy.score(list[i]);
    if(value>top){index=i;top=value}
  }
  return index;
}
export const oldest={score:()=>0};
/** @type {Policy} */
export const lookahead={score:a=>-a.loss};
/** @param {ArrayLike<number>} w @param {number[]} x @param {Float64Array} [h] */
export function score(w,x,h){
  let sum=0;
  for(let k=0;k<hidden;k++){
    const off=k*(inputs+2);
    let z=w[off+inputs];
    for(let j=0;j<inputs;j++)z+=x[j]*w[off+j];
    const v=Math.tanh(z);
    if(h)h[k]=v;
    sum+=v*w[off+inputs+1];
  }
  return sum;
}
/** @param {ArrayLike<number>} w @returns {Policy} */
export const neural=w=>({score:a=>score(w,a.x)});
/** @param {Shift} day @param {(options:Action[])=>number} choose */
export function run(day,choose){
  const s=start(day);
  for(;s.now<=last;s.now+=step){
    arrivals(s,day);
    const list=available(s);
    const action=list.length?list[choose(list)]:undefined;
    if(list.length&&!action)throw Error('Invalid action index');
    if(action)release(s,day,action.path);
    s.events.push({t:s.now,path:action?.path,count:list.length,loss:action?.loss??0,waiting:s.queue.length});
  }
  return s;
}
/** @type {{random:true}} */
export const uniform={random:true};
/** @param {Shift} day @param {Controller} policy
 * @param {(options:Action[],index:number)=>void} [observe] */
export function replay(day,policy,observe){
  // A separate stream per shift makes rewinding exact without sharing the
  // arrival generator or drawing once per frame.
  const draw=rng(Math.imul(day.seed,2654435761)^0x52ad46b1);
  return run(day,options=>{
    const index='random' in policy?Math.floor(draw()*options.length):best(options,policy);
    observe?.(options,index);
    return index;
  });
}
/** Audit the finished trajectories independently of the action masks.
 * @param {Run} s @param {Shift} day */
export function audit(s,day){
  let violations=0;
  for(const [i,f] of s.flights.entries()){
    for(const b of [...s.flights.slice(0,i),...day.storms])violations+=Number(closest(f,b).unsafe);
  }
  return violations;
}
