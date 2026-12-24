// @ts-check
// Reproduce the six-rule ranking from the frozen teacher on training traffic.
import model from './policy.json' with {type:'json'};
import {makeShift,neural,replay} from './capacity.mjs';
import {counts,total,points} from './scorecard.mjs';

const teacher=neural(model.weights);
const features=Array.from({length:10},(_,i)=>i);
/** @type {{options:number[][],winner:number}[]} */
const samples=[];
const gram=features.map(()=>Array(11).fill(0));
for(let seed=100000;seed<100256;seed++){
  replay(makeShift(seed),teacher,(list,winner)=>{
    if(list.length<2)return;
    const options=list.map(counts),scores=list.map(a=>teacher.score(a));
    samples.push({options,winner});
    // Least squares on score differences removes the irrelevant common offset.
    for(let i=0;i<list.length;i++){
      const d=options[winner].map((v,j)=>v-options[i][j]);
      d.push(scores[winner]-scores[i]);
      for(const a of features)for(let b=0;b<11;b++)gram[a][b]+=d[a]*d[b];
    }
  });
}
/** @param {number[]} weights */
function hits(weights){
  let n=0;
  for(const {options,winner} of samples){
    let top=-Infinity,chosen=0;
    for(let i=0;i<options.length;i++){
      const score=total(options[i],weights);
      if(score>top){top=score;chosen=i}
    }
    if(winner===chosen)n++;
  }
  return n;
}
/** @param {number[]} active */
function fit(active){
  const w=features.map(()=>0);
  for(let sweep=0;sweep<100;sweep++)for(const j of active){
    let residual=gram[j][10];
    for(const k of active)if(k!==j)residual-=gram[j][k]*w[k];
    w[j]=residual/gram[j][j];
  }
  let matches=-1,weights=w;
  for(let scale=1;scale<=8;scale++){
    const rounded=w.map(v=>Math.round(v*scale));
    const count=hits(rounded);
    if(count>matches){matches=count;weights=rounded}
  }
  return {active,weights,matches};
}
// Remove the feature whose omission retains the most exact choices.
// Ties use the first feature in observation order, then the smallest scale.
let student=fit(features);
while(student.active.length>6){
  student=student.active.map(j=>fit(student.active.filter(k=>j!==k))).sort((a,b)=>b.matches-a.matches)[0];
}
console.log('Extracted points',JSON.stringify(student.weights));
console.log('Training agreement',student.matches,'/',samples.length);
if(student.weights.some((v,i)=>v!==points[i]))throw Error('Review extracted points before updating scorecard.mjs');
