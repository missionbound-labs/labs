// @ts-check
// Episodic REINFORCE with a leave-one-out baseline on identical traffic.
import {rng} from './world.mjs';
import {run,replay,score,neural,oldest,lookahead,params,hidden,inputs,makeShift} from './capacity.mjs';
/** @param {(point:{epoch:number,value:number})=>void} onPoint */
export function trainPolicy(onPoint){
  const draw=rng(981723);
  const train=Array.from({length:256},(_,i)=>makeShift(100000+i));
  const valid=Array.from({length:40},(_,i)=>makeShift(200000+i));
  const initial=Array.from({length:params},()=>draw()-.5),w=Float64Array.from(initial);
  const zero=()=>new Float64Array(params);
  const m=zero(),v=zero();
  const batch=10,samples=6,epochs=240;
  const h=new Float64Array(hidden);
  /** @param {ReturnType<typeof makeShift>} shift */
  function episode(shift){
    const grad=zero();
    const s=run(shift,actions=>{
      if(actions.length===1)return 0;
      const logits=actions.map(a=>score(w,a.x));
      const peak=Math.max(...logits);
      const p=logits.map(l=>Math.exp(l-peak));
      const total=p.reduce((a,b)=>a+b,0);
      let r=draw()*total,chosen=0;
      while(chosen+1<p.length&&r>=p[chosen])r-=p[chosen++];
      // Derivative of log softmax for the sampled route.
      for(let i=0;i<p.length;i++){
        const x=actions[i].x,delta=Number(i===chosen)-p[i]/total;
        score(w,x,h);
        for(let k=0;k<hidden;k++){
          const off=k*(inputs+2);
          const dz=delta*w[off+inputs+1]*(1-h[k]*h[k]);
          for(let j=0;j<inputs;j++)grad[off+j]+=dz*x[j];
          grad[off+inputs]+=dz;
          grad[off+inputs+1]+=delta*h[k];
        }
      }
      return chosen;
    });
    // All admitted flights finish by the horizon. No teacher or route labels.
    return {reward:s.flights.length,grad};
  }
  /** @param {import('./capacity.mjs').Policy} policy */
  const mean=policy=>valid.reduce((n,d)=>n+replay(d,policy).flights.length,0)/valid.length;
  const history=[];
  let top=-Infinity,chosen=0,weights=initial;
  for(let epoch=0;epoch<=epochs;epoch++){
    if(epoch){
      const g=zero();
      for(let b=0;b<batch;b++){
        const day=train[Math.floor(draw()*train.length)];
        const group=Array.from({length:samples},()=>episode(day));
        const average=group.reduce((n,e)=>n+e.reward,0)/samples;
        for(const e of group){
          const advantage=(e.reward-average)/(samples-1)/batch;
          for(let j=0;j<params;j++)g[j]+=advantage*e.grad[j];
        }
      }
      for(let j=0;j<params;j++){
        m[j]=.9*m[j]+.1*g[j];v[j]=.999*v[j]+.001*g[j]**2;
        const rate=.045*(1-.65*epoch/epochs);
        w[j]+=rate*(m[j]/(1-.9**epoch))/(Math.sqrt(v[j]/(1-.999**epoch))+1e-8);
      }
    }
    if(epoch%10===0){
      const value=mean(neural(w));
      history.push({epoch,value});
      onPoint({epoch,value});
      if(value>top){chosen=epoch;top=value;weights=Array.from(w)}
    }
  }
  return {initial,weights,chosen,history,oldest:mean(oldest),lookahead:mean(lookahead),episodes:epochs*batch*samples};
}
