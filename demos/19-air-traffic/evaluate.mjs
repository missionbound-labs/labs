// @ts-check
import {measure,testSeeds,summarize,fidelity,freshSeeds} from './benchmark.mjs';
import {rng} from './world.mjs';
const random=rng(792134);
const seeds=process.argv.includes('--fresh')
  ?freshSeeds
  :process.argv.includes('--extra')
  ?Array.from({length:1000},()=>1000000+Math.floor(random()*4000000000))
  :testSeeds;
const rows=seeds.map(seed=>measure(seed));
const totals=summarize(rows);
console.log('Shifts:',rows.length,'· wins/ties/losses are for trained RL vs each row.');
console.table(totals);
console.log('Same choice among multiple feasible pairs on RL states:',fidelity(rows));
if(totals.some(r=>r.violations!==0))throw Error('Invalid route detected');
