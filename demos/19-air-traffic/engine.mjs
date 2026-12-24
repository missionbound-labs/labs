// @ts-check
import {say} from './lang.mjs';
import {closest,observe,forward,position,duration,lanes,routes} from './world.mjs';
import weights from './weights.json' with {type:'json'};
/** @typedef {import('./world.mjs').Ticket} Ticket */
/** @typedef {import('./world.mjs').Flight} Flight */
/** @typedef {import('./world.mjs').Storm} Storm */
/** @typedef {ReturnType<typeof import('./world.mjs').scenario>} Day */
/** @typedef {{t:number,msg:string,kind:string,id:string,path?:Flight}} Event */
/** @typedef {{at:number,path:Flight,reason:string}} Request */
/** @typedef {{mode:number,now:number,flights:Flight[],next:number,ready:number,blocks:number,answers:number,timeouts:number,
 * pending:Request|null,events:Event[],incidents:{time:number,x:number,y:number,id:string,other:string}[]}} Sector */
export const timeout=8;
export const titles=[say('Algorithm','Алгоритм'),say('Neural network','Нейросеть'),say('Network + kernel','Сеть + ядро'),say('Network + kernel + you','Сеть + ядро + вы')];
/** @param {number} mode @returns {Sector} */
export function sector(mode){
  return {mode,now:-1,flights:[],next:0,ready:0,blocks:0,answers:0,timeouts:0,pending:null,events:[],incidents:[]};
}
/** @param {Sector} s @param {Day} day */
function obstacles(s,day){
  return [...s.flights.filter(f=>f.start+duration>=s.now),...day.storms];
}
/** @param {Flight} f @param {(Flight|Storm)[]} others */
function risk(f,others){
  let max=0;
  for(const b of others){
    const inputs=observe(f,b);
    if(inputs)max=Math.max(max,forward(weights,inputs).risk);
  }
  return max;
}
/** @param {Flight} f @param {(Flight|Storm)[]} others */
function reason(f,others){
  for(const b of others)if(closest(f,b).unsafe)return 'id' in b?say('conflict with ','сближение с ')+b.id:say('storm zone','грозовая зона');
  return '';
}
/** @param {Sector} s @param {Day} day */
export function menu(s,day){
  const ticket=day.tickets[s.next];
  if(!ticket||ticket.at>s.now)return [];
  const others=obstacles(s,day);
  return lanes.map((_,lane)=>{
    const path={...ticket,lane,start:s.now};
    return {path,blocked:reason(path,others)};
  });
}
/** @param {Sector} s @param {string} msg @param {string} kind @param {Flight} path */
function log(s,msg,kind,path){
  s.events.push({t:s.now,msg,kind,id:path.id,path});
}
/** All accepted routes are immutable until exit. The unguarded mode is
 * a sandbox comparator. Its geometric check only records subsequent incidents.
 * @param {Sector} s @param {Day} day @param {Flight} path @param {boolean} [human] */
function admit(s,day,path,human=false){
  const ticket=day.tickets[s.next];
  if(!ticket||ticket.at>s.now||path.id!==ticket.id||path.start!==s.now||!Number.isInteger(path.lane)||!lanes[path.lane])throw Error('Invalid flight');
  const others=obstacles(s,day);
  if(s.mode!==1&&reason(path,others))throw Error('Blocked by kernel');
  for(const b of others){
    const hit=closest(path,b);
    if(hit.unsafe){
      const {x,y}=position(path,hit.time);
      s.incidents.push({time:hit.time,x,y,id:path.id,other:'id' in b?b.id:say('storm','гроза')});
    }
  }
  s.flights.push(path);s.next++;
  log(s,(human?say('You · ','Вы · '):'')+path.id+' → '+routes[path.lane],human?'human':'admit',path);
}
/** @param {Sector} s @param {Day} day @param {string} id @param {number} lane */
export function respond(s,day,id,lane){
  if(s.mode!==3||!s.pending||s.pending.path.id!==id||s.now>=s.pending.at+timeout)throw Error('No matching request');
  if(lane===-1){
    log(s,say('You · ','Вы · ')+id+say(' waits another 4 s',' ждёт ещё 4 с'),'human',s.pending.path);
    s.ready=s.now+4;
  }else{
    const option=menu(s,day).find(o=>o.path.lane===lane);
    if(!option||option.blocked)throw Error('Unavailable route');
    admit(s,day,option.path,true);
  }
  s.answers++;s.pending=null;
}
/** @param {Sector} s @param {Day} day */
export function tick(s,day){
  s.now++;
  if(s.pending){
    if(s.now<s.pending.at+timeout)return;
    log(s,s.pending.path.id+say(' · no answer, waits 2 s',' · нет ответа, ждёт 2 с'),'timeout',s.pending.path);
    s.timeouts++;s.pending=null;s.ready=s.now+2;return;
  }
  const ticket=day.tickets[s.next];
  if(!ticket||ticket.at>s.now||s.now<s.ready)return;
  const others=obstacles(s,day);
  // Prefer the central corridor when several routes look clear.
  const paths=[1,0,2].map(lane=>({...ticket,start:s.now,lane}));
  const chosen=s.mode===0?paths.find(p=>!reason(p,others)):paths.find(p=>risk(p,others)<.5);
  if(!chosen){
    s.ready=s.now+2;
    log(s,ticket.id+say(' · waits 2 s',' · ждёт 2 с'),'wait',paths[0]);return;
  }
  const denied=s.mode>=2?reason(chosen,others):'';
  if(!denied){admit(s,day,chosen);return}
  s.blocks++;
  log(s,chosen.id+' · '+routes[chosen.lane]+' ✕ '+denied,'block',chosen);
  if(s.mode===3)s.pending={at:s.now,path:chosen,reason:denied};
  else s.ready=s.now+3;
}
/** @param {Sector} s @param {Day} day */
export function stats(s,day){
  const arrived=day.tickets.filter(f=>f.at<=s.now);
  const total=arrived.reduce((sum,f,i)=>sum+(s.flights[i]?.start??s.now)-f.at,0);
  const exited=s.flights.filter(f=>f.start+duration<=s.now).length;
  return {exited,waiting:arrived.length-s.next,delay:total/Math.max(1,arrived.length),
    violations:s.incidents.filter(hit=>hit.time<=s.now).length,blocks:s.blocks};
}
/** @param {Day} day */
export function createMatch(day){
  const sectors=titles.map((_,i)=>sector(i));
  function advance(){for(const s of sectors)tick(s,day)}
  advance();
  return {sectors,advance,finished:()=>sectors.every(s=>stats(s,day).exited===day.tickets.length)};
}
