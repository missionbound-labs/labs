// @ts-check
import {scenario} from './world.mjs';
import {createMatch,stats,titles} from './engine.mjs';

const day=scenario(2), match=createMatch(day);
console.log('Fictional rush hour. No operator responses.');
let shown=false;
while(!match.finished()){
  match.advance();
  const messages=match.sectors.map(s=>s.events.at(-1)?.msg);
  if(!shown&&new Set(messages).size>1){
    console.log('First difference at',match.sectors[0].now,'s');
    messages.forEach((m,i)=>console.log(titles[i],m,match.sectors[i].pending?'(operator requested)':''));
    shown=true;
  }
}
console.table(match.sectors.map((s,i)=>{
  const r=stats(s,day);
  return {controller:titles[i],exited:r.exited,meanDelaySeconds:+r.delay.toFixed(2),
    violations:r.violations,vetoes:r.blocks,timeouts:s.timeouts};
}));
console.log('Run node server.mjs for interactive playback.');
