// @ts-check
import {say} from './lang.mjs';
/** @typedef {import('./capacity.mjs').Action} Action */
// Convert the normalized observations to counts. No network is loaded here.
// Index order follows available() in capacity.mjs.
const units=[20,6,1,1,2,5,15,5,5,3];
/** @param {Action} a */
export const counts=a=>a.x.map((x,i)=>Math.round(x*units[i]));
// Fitted on training trajectories by distill.mjs. Larger totals win.
export const points=[0,0,-5,0,4,1,-1,0,-1,-2];
export const terms=[
  {index:2,label:say('Route through the center','Маршрут через центр')},
  {index:4,label:say('For each step from the entry lane to the intermediate point','За каждый шаг от полосы входа до промежуточной точки')},
  {index:5,label:say('For each other flight in the same direction among the first six','За каждый другой рейс в том же направлении в первой шестёрке')},
  {index:6,label:say('For each option closed to other flights over the next three ticks','За каждый вариант, закрытый другим рейсам за три следующих такта')},
  {index:8,label:say('Extra for each case where a flight is left with no options at all','Дополнительно за каждый случай, когда у рейса не остаётся ни одного варианта')},
  {index:9,label:say('For each route now available to the flight itself','За каждый доступный сейчас маршрут самого рейса')}
];
/** @param {number[]} values @param {number[]} weights */
export function total(values,weights){
  let sum=0;
  for(let j=0;j<values.length;j++)sum+=values[j]*weights[j];
  return sum;
}
/** @type {import('./capacity.mjs').Policy} */
export const rules={score:a=>total(counts(a),points)};
