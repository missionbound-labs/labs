// @ts-check
import {sizes,recipes,initialMl} from './volume.mjs';
export {sizes};
export const flow = {start:.09,end:.96};
export const milkTypes = ['none','dairy','oat','soy'];
export const milkDose=60, milkCapacity=180;
/** @typedef {{ml:number,strength:number,milk?:string}} Order */
/** @param {{ml:number,milk?:string}} drink */
export const volume=drink=>drink.ml+((drink.milk??'none')==='none'?0:milkDose);
export const doses = [7,10,14];
/** @param {typeof recipes} options */
export const actionIdsFor = options => [
  'power_on','power_off','fill_water','add_beans','place_cup','remove_cup','serve','brew',
  ...options.map(r=>r.action), ...[1,2,3].map(n=>'strength_'+n),
  ...milkTypes.map(id=>'milk_'+id), ...milkTypes.slice(1).map(id=>'refill_'+id)
];
export const actionIds=actionIdsFor(recipes);
export function initial(){
  return {on:false,phase:'off',water:150,beans:25,cup:'empty',ml:initialMl,strength:2,
    milk:'none',tanks:{dairy:milkCapacity,oat:milkCapacity,soy:milkCapacity},
    since:0,duration:0,served:0};
}
/** @typedef {ReturnType<typeof initial>} State */
/** @param {State} s */
export function available(s){
  if(s.phase==='pouring'||s.phase==='frothing')return [];
  const a=[s.on?'power_off':'power_on'];
  if(s.water<300)a.push('fill_water');
  if(s.beans<50)a.push('add_beans');
  a.push(s.cup==='full'?'serve':s.cup==='empty'?'remove_cup':'place_cup');
  if(s.cup!=='full'){
    a.push(...milkTypes.filter(id=>id!==s.milk).map(id=>'milk_'+id));
    if(s.milk!=='none'&&s.tanks[s.milk]<milkCapacity)a.push('refill_'+s.milk);
    a.push(...recipes.filter(r=>r.ml!==s.ml).map(r=>r.action),
      ...[1,2,3].filter(n=>n!==s.strength).map(n=>'strength_'+n));
  }
  if(!blocker(s))a.push('brew');
  return a;
}
/** @param {State} s */
export function blocker(s){
  if(s.phase==='pouring')return 'alreadyPouring';
  if(s.phase==='frothing')return 'deliveringMilk';
  if(s.cup==='full')return 'takeFirst';
  if(!s.on)return 'needPower';
  if(s.phase==='heating')return 'needHeat';
  if(s.cup==='absent')return 'needCup';
  if(s.water<s.ml)return 'needWater';
  if(s.beans<doses[s.strength-1])return 'needBeans';
  if(s.milk!=='none'&&s.tanks[s.milk]<milkDose)return 'refill_'+s.milk;
  return '';
}
/** All actors go through this transition. @param {State} s @param {string} id @param {number} now */
export function execute(s,id,now){
  if(!available(s).includes(id))throw Error((id==='brew'&&blocker(s))||'unavailable');
  if(id==='power_on'){s.on=true;s.phase='heating';s.since=now;s.duration=3200}
  if(id==='power_off'){s.on=false;s.phase='off';s.duration=0}
  if(id==='fill_water')s.water=300;
  if(id==='add_beans')s.beans=50;
  if(id.startsWith('milk_'))s.milk=id.slice(5);
  if(id.startsWith('refill_'))s.tanks[s.milk]=milkCapacity;
  if(id==='place_cup')s.cup='empty';
  if(id==='serve'){s.served++;s.cup='absent'}
  if(id==='remove_cup')s.cup='absent';
  if(id.startsWith('size_'))s.ml=Number(id.slice(5));
  if(id.startsWith('strength_'))s.strength=Number(id.slice(9));
  if(id==='brew'){
    s.phase='pouring';s.since=now;s.duration=3700+s.ml*25;
    s.beans-=doses[s.strength-1];s.water-=s.ml;
  }
}
/** @param {State} s @param {number} now */
export function update(s,now){
  if(!s.duration||now-s.since<s.duration)return false;
  if(s.phase==='pouring'&&s.milk!=='none'){
    s.tanks[s.milk]-=milkDose;
    s.phase='frothing';s.since=now;s.duration=2800;
    return true;
  }
  if(s.phase==='pouring'||s.phase==='frothing')s.cup='full';
  s.phase='ready';s.duration=0;
  return true;
}
/** @param {Pick<State,'cup'|'ml'|'strength'|'milk'>} s @param {Order} goal */
export function complete(s,goal){
  return s.cup==='full'&&s.ml===goal.ml&&s.strength===goal.strength&&s.milk===(goal.milk??'none')
}
/** @param {State} s */
export function page(s){
  const {since,duration,...state}=s;
  return {state:{...state,tanks:{...s.tanks}},actions:available(s)};
}
/** A delegated order cannot substitute milk or brew the wrong recipe.
 * @param {State} s @param {Order} goal */
export function orderPage(s,goal){
  const screen=page(s);
  const milk=goal.milk??'none';
  screen.actions=screen.actions.filter(id=>{
    if(id.startsWith('milk_'))return id==='milk_'+milk;
    if(id.startsWith('refill_'))return id==='refill_'+milk;
    if(id==='brew')return s.milk===milk&&s.strength===goal.strength&&s.ml===goal.ml;
    return true;
  });
  return screen;
}
/** The offline driver uses the same observation as the model.
 * @param {ReturnType<typeof page>} screen @param {Order} goal */
export function policy({state:s,actions},goal){
  if(complete(s,goal)||!actions.length)return null;
  const milk=goal.milk??'none';
  const id=s.cup==='full'?'serve':!s.on?'power_on':s.water<goal.ml?'fill_water':
    s.beans<doses[goal.strength-1]?'add_beans':s.cup==='absent'?'place_cup':
    s.milk!==milk?'milk_'+milk:milk!=='none'&&s.tanks[milk]<milkDose?'refill_'+milk:
    s.ml!==goal.ml?'size_'+goal.ml:s.strength!==goal.strength?'strength_'+goal.strength:'brew';
  return actions.includes(id)?id:null;
}
