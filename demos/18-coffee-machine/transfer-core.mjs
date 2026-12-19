// @ts-check
// A controlled change to Crema's refill rule. Run with node transfer.mjs.
import {initial,orderPage,execute,update,complete,sizes,milkTypes,policy} from './machine.mjs';
import {encode,rank} from './neural.mjs';
import {createNetwork,trainEpoch} from './training.mjs';
import base from './weights.json' with {type:'json'};
export {base};

/** @typedef {import('./machine.mjs').Order} Order */
/** @typedef {import('./neural.mjs').Network} Network */
/** @typedef {{goal:Order,on:boolean,water:number}} Trial */
/** @param {number} seed */
function rng(seed){
  return ()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
}

/** @param {ReturnType<typeof initial>} s @param {Order} goal @param {boolean} interlock */
function menu(s,goal,interlock){
  const screen=orderPage(s,goal);
  if(interlock&&s.on)screen.actions=screen.actions.filter(id=>id!=='fill_water');
  return screen;
}
/** @param {Trial} trial @param {boolean} interlock
 * @param {Network|null} net A null network records demonstrations by the teacher.
 * @param {boolean} secondOnce Diagnostic only. Override the first unnecessary power-off. */
export function run({goal,on,water},interlock,net,secondOnce=false){
  const s={...initial(),on,water,phase:on?'ready':'off'};
  const trace=[],examples=[];
  let intervention=null;
  while(!complete(s,goal)&&trace.length<10){
    const screen=menu(s,goal,interlock);
    const choices=net?rank(net,screen,goal):[];
    let id=net?choices[0].id:
      interlock&&s.water<goal.ml?(s.on?'power_off':'fill_water'):policy(screen,goal);
    if(secondOnce&&!intervention&&id==='power_off'&&s.water>=goal.ml&&choices[1]){
      intervention={step:trace.length,from:id,to:choices[1].id};
      id=choices[1].id;
    }
    if(!id||!screen.actions.includes(id))throw Error('Command unavailable');
    if(!net)examples.push({inputs:encode(screen,goal),target:screen.actions.indexOf(id)});
    trace.push(id);
    execute(s,id,0);
    while(s.duration)update(s,s.since+s.duration);
  }
  const success=complete(s,goal);
  if(!net&&!success)throw Error('Incomplete teacher order');
  return {success,trace,examples,intervention};
}

/** @param {number[]} volumes @param {boolean[]} power */
function suite(volumes,power){
  const cases=[];
  for(const ml of volumes)for(const strength of [1,2,3])for(const milk of milkTypes)
    for(const on of power)for(const water of [0,150])cases.push({goal:{ml,strength,milk},on,water});
  return cases;
}
export const original=suite(sizes,[false]);
export const heldOut=suite(sizes.slice(-1),[true,false]);
const training=suite(sizes.slice(0,-1),[true,false]);
/** @param {Network} net @param {Trial[]} trials @param {boolean} interlock */
export function wins(net,trials,interlock){
  return trials.filter(t=>run(t,interlock,net).success).length;
}
/** Both networks sum their hidden neurons' contributions to a single action score.
 * @param {Network} adapter */
function attach(adapter){
  return {hidden:base.hidden.concat(adapter.hidden),output:base.output.concat(adapter.output)};
}
export const example={goal:{ml:sizes[sizes.length-1],strength:2,milk:'oat'},on:false,water:0};
export const modes=['scratch','full','adapter'];
/** @param {string} mode @param {number} seed */
function learner(mode,seed){
  const shuffle=rng(1000+seed);
  const adapter=mode==='adapter';
  const net=mode==='full'?structuredClone(base):createNetwork(rng(2000+seed),adapter?4:12,adapter);
  return {
    /** @param {import('./training.mjs').Example[]} examples
     * @param {(net:Network)=>void} [afterPass] */
    learn(examples,afterPass){
      const inputs=examples.slice();
      for(let epoch=0;epoch<8;epoch++){
        trainEpoch(net,inputs,shuffle,epoch,adapter?base:undefined);
        afterPass?.(adapter?attach(net):net);
      }
    },
    model:()=>adapter?attach(net):net
  };
}
/** @param {number} seed */
function stream(seed){
  if(!training.length)throw Error('Choose at least two volumes to reserve one for evaluation');
  const draw=rng(seed);
  return ()=>training[Math.floor(draw()*training.length)];
}
/** @param {string} mode @param {number} count @param {number} seed */
export function fit(mode,count,seed){
  const student=learner(mode,seed);
  student.learn(Array.from({length:count},stream(seed)).flatMap(t=>run(t,true,null).examples));
  return student.model();
}

// One click advances all three persistent learners by exactly one demonstration.
// Clone each checkpoint so a past point can be played even as training continues.
/** @param {number} seed */
export function liveCourse(seed){
  const next=stream(seed);
  const students=modes.map(mode=>learner(mode,seed));
  let count=0;
  /** @param {Trial|null} order */
  function snapshot(order){
    const models=new Map(modes.map((id,i)=>[id,structuredClone(students[i].model())]));
    return {count,order,models};
  }
  return {
    start:snapshot(null),
    step(){
      const order=next();
      const {examples}=run(order,true,null);
      for(const student of students)student.learn(examples);
      count++;
      return snapshot(order);
    }
  };
}

// Replay seed 1 in isolation. The alternate order changes only the target volume.
// Its extra dial action also changes the number and order of gradient updates.
/** @param {number} [replacementMl] */
export function inspectEleven(replacementMl){
  const student=learner('scratch',1),next=stream(1);
  const probe={...initial(),on:true,phase:'ready',water:300,milk:example.goal.milk};
  const screen=menu(probe,example.goal,true);
  /** @param {Network} model */
  function measure(model){
    const choices=rank(model,screen,example.goal);
    const size=choices.find(a=>a.id==='size_'+example.goal.ml);
    const off=choices.find(a=>a.id==='power_off');
    if(!size||!off)throw Error('This example needs a separate volume control');
    const attempts=heldOut.map(t=>run(t,true,model));
    const adjustments=heldOut.map(t=>run(t,true,model,true));
    return {
      size:size.score,off:off.score,choice:choices[0].id,
      wins:attempts.filter(r=>r.success).length,
      loops:attempts.filter(r=>r.trace.join(' ').includes('power_off power_on power_off')).length,
      changed:adjustments.filter(r=>r.intervention?.to===size.id).length,
      corrected:adjustments.filter(r=>r.success).length,
      original:run(example,true,model),alternative:run(example,true,model,true)
    };
  }
  const lessons=[],passes=[];
  for(let n=1;n<=12;n++){
    const sampled=next();
    const order=n===11&&replacementMl!==undefined
      ?{...sampled,goal:{...sampled.goal,ml:replacementMl}}:sampled;
    const demo=run(order,true,null);
    student.learn(demo.examples,n===11?net=>passes.push(measure(net)):undefined);
    if(n>=9)lessons.push({n,order,trace:demo.trace,result:measure(student.model())});
  }
  return {lessons,passes,probe,goal:example.goal};
}
