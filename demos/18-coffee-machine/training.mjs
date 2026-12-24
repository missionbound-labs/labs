// @ts-check
import {forward,inputCount} from './neural.mjs';
/** @typedef {import('./neural.mjs').Network} Network */
/** @typedef {{inputs:number[][],target:number}} Example */

/** @param {()=>number} random @param {number} width @param {boolean} zeroOutput */
export function createNetwork(random,width=12,zeroOutput=false){
  const weight=()=>random()*.6-.3;
  return {hidden:Array.from({length:width},()=>Array.from({length:inputCount+1},weight)),
      output:Array.from({length:width},zeroOutput?()=>0:weight)};
}
// Softmax cross entropy over the offered commands, with online gradient descent.
/** @param {Network} net @param {Example[]} examples @param {()=>number} random
 * @param {number} epoch @param {Network} [base] Optional frozen scorer for a residual adapter. */
export function trainEpoch(net,examples,random,epoch,base){
  let correct=0;
  const rate=.06/(1+epoch*.16);
  for(let k=examples.length-1;k>=0;k--){
    const index=Math.floor(random()*(k+1));
    [examples[index],examples[k]]=[examples[k],examples[index]];
    const {inputs,target}=examples[k];
    const rows=inputs.map(x=>forward(net,x));
    if(base)rows.forEach((r,i)=>{r.score+=forward(base,inputs[i]).score});
    const max=Math.max(...rows.map(r=>r.score));
    if(rows[target].score===max)correct++;
    const exp=rows.map(r=>Math.exp(r.score-max));
    const total=exp.reduce((a,b)=>a+b,0);
    const output=net.output.slice();
    for(const [i,{activations}] of rows.entries()){
      const grad=rate*(exp[i]/total-Number(i===target));
      for(let j=0;j<output.length;j++){
        const h=activations[j],dh=grad*output[j]*(1-h*h);
        net.output[j]-=grad*h;
        const row=net.hidden[j];
        for(let n=0;n<inputCount;n++)row[n]-=dh*inputs[i][n];
        row[inputCount]-=dh;
      }
    }
  }
  return correct;
}
