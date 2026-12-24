// @ts-check
import {readFileSync} from 'node:fs';
import {evaluate,trial} from './engine.mjs';
const data=JSON.parse(readFileSync(new URL('replay.json',import.meta.url),'utf8'));
for(const t of [0,60,80,90,100]){
  const {asked,ok,wrong,missed}=evaluate(data,t);
  console.log({threshold:t,asked,ok,wrong,missed});
}
const run=trial(data.find(/** @param {{text:string}} r */ r=>r.text==='today is the day i should pay my electric bill'),80);
run.confirm();
run.execute(750);
console.log('Approved 500, bill changed to 750. Charges A–D:',run.charges);
console.log('D now offers:',run.actions);
