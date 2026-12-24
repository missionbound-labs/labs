// @ts-check
import {say} from './lang.mjs';
// Invented 2-D coordinates and clock. No real navigation data or units.
export const duration=36, gap=46, lanes=[50,150,250];
export const routes=[say('North','Север'),say('Center','Центр'),say('South','Юг')];
/** @typedef {{id:string,at:number,east:boolean,entry:number,exit:number}} Ticket */
/** @typedef {Ticket & {start:number,lane:number}} Flight */
/** @typedef {{x:number,y:number,r:number,from:number,to:number}} Storm */
/** @typedef {{x:number,y:number}} Point */
/** @param {number} seed */
export function rng(seed){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}
/** @param {number} variant */
export function scenario(variant){
  const draw=rng(2041+variant*543);
  const count=[22,28,36][variant];
  let at=0;
  const tickets=Array.from({length:count},(_,i)=>{
    if(i)at+=Math.floor(3+draw()*[7,6,4][variant]);
    const entry=Math.floor(draw()*3);
    return Object.freeze({id:'M'+(101+i),at,east:draw()>.5,entry,exit:2-entry});
  });
  const storms=[
    {x:332,y:139,r:66,from:36,to:74},
    {x:204,y:219,r:59,from:65,to:117},
    {x:467,y:86,r:61,from:85,to:146}
  ].slice(0,variant+1);
  return {tickets:Object.freeze(tickets),storms};
}
/** @param {Flight} f @param {number} time */
export function position(f,time){
  const t=(time-f.start)/duration;
  const mid=lanes[f.lane];
  return {x:660*(f.east?t:1-t),y:t<=.5?lanes[f.entry]+(mid-lanes[f.entry])*2*t:
    mid+(lanes[f.exit]-mid)*(2*t-1)};
}
/** @param {Point} a @param {Point} b */
const delta=(a,b)=>({x:a.x-b.x,y:a.y-b.y});
/** @param {Flight|Storm} b @param {number} t */
const locate=(b,t)=>'id' in b?position(b,t):b;
/** @param {Flight} a @param {Flight|Storm} b */
function overlap(a,b){
  const plane='id' in b;
  return {lo:Math.max(a.start,plane?b.start:b.from),hi:Math.min(a.start+duration,plane?b.start+duration:b.to),limit:plane?gap:b.r};
}
// Relative motion is linear between turns. Project the origin onto every
// relative segment, including the overlap endpoints, rather than just sampling.
 /** @param {Flight} a @param {Flight|Storm} b */
export function closest(a,b){
  const {lo,hi,limit}=overlap(a,b);
  const cuts=[lo,hi,a.start+duration/2];
  if('id' in b)cuts.push(b.start+duration/2);
  const ts=cuts.filter(t=>t>=lo&&t<=hi).sort((x,y)=>x-y);
  let distance=Infinity,time=lo;
  for(let i=1;i<ts.length;i++){
    const t=ts[i-1],u=ts[i];
    const p=delta(position(a,t),locate(b,t)),v=delta(delta(position(a,u),locate(b,u)),p);
    const k=Math.max(0,Math.min(1,-(p.x*v.x+p.y*v.y)/(v.x*v.x+v.y*v.y||1)));
    const d=Math.hypot(p.x+k*v.x,p.y+k*v.y);
    if(d<distance){distance=d;time=t+k*(u-t)}
  }
  return {time,distance,limit,unsafe:distance<limit-1e-8};
}
// The learned estimator only gets a coarse sample every eight simulated seconds.
 /** @param {Flight} a @param {Flight|Storm} b */
export function observe(a,b){
  const {lo,hi,limit}=overlap(a,b);
  if(lo>hi)return null;
  const samples=[];
  for(let t=lo;t<hi+8;t+=8){
    const k=Math.min(hi,t),p=delta(position(a,k),locate(b,k));
    samples.push(Math.min(3,Math.hypot(p.x,p.y)/limit));
    if(k===hi)break;
  }
  samples.sort((x,y)=>x-y);
  return [samples[0]-1,(samples[1]??3)-1,Number('id' in b&&a.east!==b.east),Number('r' in b),(hi-lo)/duration];
}
/** @typedef {{w:number[][],out:number[]}} Network */
/** @param {Network} net @param {number[]} x */
export function forward(net,x){
  const h=net.w.map(row=>Math.tanh(x.reduce((sum,v,j)=>sum+row[j]*v,row[x.length])));
  const z=h.reduce((sum,v,i)=>sum+v*net.out[i],net.out[h.length]);
  return {h,risk:1/(1+Math.exp(-z))};
}
