// @ts-check
// Rebuild the tiny browser policy with Node alone. No inference credentials.
import {writeFile} from 'node:fs/promises';
import {initial,orderPage,policy,execute,update,complete,sizes,milkTypes} from './machine.mjs';
import {encode} from './neural.mjs';
import {createNetwork,trainEpoch} from './training.mjs';

let seed=1804;
function random(){
  seed=(Math.imul(1664525,seed)+1013904223)>>>0;
  return seed/4294967296;
}
/** @template T @param {readonly T[]} values */
const pick=values=>values[Math.floor(random()*values.length)];
const trainingSizes=sizes.length>1?sizes.slice(0,-1):sizes;
const strength=()=>pick([1,2,3]);
const examples=[];
for(let episode=0;episode<640;episode++){
  const s=initial();
  const goal={ml:pick(trainingSizes),milk:pick(milkTypes),strength:strength()};
  s.cup=pick(['empty','absent','full']);
  s.ml=pick(trainingSizes);s.strength=strength();s.milk=pick(milkTypes);
  s.on=random()<.5;s.phase=s.on?'ready':'off';
  s.water=pick([0,32,72,105,150,300]);s.beans=pick([0,5,9,13,25,50]);
  for(const milk of Object.keys(s.tanks))s.tanks[milk]=pick([0,60,120,180]);
  for(let step=0;step<10&&!complete(s,goal);step++){
    const screen=orderPage(s,goal);
    screen.actions=screen.actions.filter(id=>!id.startsWith('size_')||trainingSizes.includes(Number(id.slice(5))));
    const id=policy(screen,goal);
    if(!id)throw Error('Missing teacher action');
    // Also reserve a combination of shortages for a separate evaluation.
    if(!(s.cup==='absent'&&s.tanks.oat===0)){
      examples.push({inputs:encode(screen,goal),target:screen.actions.indexOf(id)});
    }
    execute(s,id,step*20000);
    while(s.duration)update(s,s.since+s.duration);
  }
  if(!complete(s,goal))throw Error('Teacher did not finish');
}

const net=createNetwork(random);
for(let epoch=0;epoch<18;epoch++){
  const correct=trainEpoch(net,examples,random,epoch);
  console.log('Epoch',epoch+1,'teacher agreement',correct,'/',examples.length);
}
const json=JSON.stringify(net,(_,v)=>typeof v==='number'?Number(v.toFixed(7)):v);
await writeFile(new URL('weights.json',import.meta.url),json+'\n');
