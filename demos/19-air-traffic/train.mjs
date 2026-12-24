// @ts-check
import {writeFile} from 'node:fs/promises';
import {rng,observe,closest,forward} from './world.mjs';
const draw=rng(79113),weight=()=>draw()-.5;
const plane=()=>({id:'sample',at:0,east:draw()>.5,entry:Math.floor(draw()*3),exit:Math.floor(draw()*3),start:0,lane:Math.floor(draw()*3)});
const net={w:Array.from({length:8},()=>Array.from({length:6},weight)),out:Array.from({length:9},weight)};
for(let n=0;n<40000;n++){
  const a=plane();
  const b=draw()<.7?{...plane(),start:-Math.floor(draw()*35)}:
    {x:130+draw()*400,y:30+draw()*240,from:draw()*18,to:18+draw()*18,r:54+draw()*18};
  const x=observe(a,b);
  if(!x)continue;
  const {risk,h}=forward(net,x);
  const delta=(risk-Number(closest(a,b).unsafe))*.06/(1+n/40000);
  for(let i=0;i<h.length;i++){
    const grad=delta*net.out[i]*(1-h[i]*h[i]);
    net.out[i]-=delta*h[i];
    for(let j=0;j<5;j++)net.w[i][j]-=grad*x[j];
    net.w[i][5]-=grad;
  }
  net.out[8]-=delta;
}
await writeFile(new URL('weights.json',import.meta.url),JSON.stringify(net,(_,v)=>typeof v==='number'?Number(v.toFixed(8)):v)+'\n');
