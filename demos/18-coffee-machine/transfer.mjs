// @ts-check
import assert from 'node:assert/strict';
import {base,fit,original,heldOut,example,modes,run,wins} from './transfer-core.mjs';
const before=JSON.stringify(base);
console.log('Original suite, starts off. A / B / total',wins(base,original,false),wins(base,original,true),original.length);
console.log('B before training:',run(example,true,base).trace.join(' '));
console.log('Held-out orders',heldOut.length,'B without adaptation',wins(base,heldOut,true));
const results=[];
for(const count of [0,8,32,128,512]){
  for(const mode of modes){
    const scores=[],retention=[];
    for(let seed=1;seed<=5;seed++){
      const model=fit(mode,count,seed);
      scores.push(wins(model,heldOut,true));
      retention.push(wins(model,heldOut,false));
      if(mode==='adapter'&&seed===1&&count===32)console.log('B with adapter:',run(example,true,model).trace.join(' '));
    }
    results.push({count,mode,B:scores.join(' '),A:retention.join(' ')});
  }
}
assert.equal(JSON.stringify(base),before);
console.table(results);
