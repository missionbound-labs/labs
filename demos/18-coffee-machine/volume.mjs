// @ts-check
import spec from './volume.json' with {type:'json'};

/** @param {typeof spec} source */
export function readVolume(source){
  const {options,initialMl,orderMl}=source;
  if(!Array.isArray(options)||!options.length)throw Error('volume.json needs options');
  let previous=0;
  const recipes=options.map(({ml,strength,name})=>{
    if(!Number.isInteger(ml)||ml<=previous||ml>300)
      throw Error('volume.json needs increasing positive whole ml up to the 300 ml water tank');
    if(![1,2,3].includes(strength))throw Error('Invalid strength for '+ml+' ml');
    for(const lang of /** @type {const} */ (['en','ru','he'])){
      if(typeof name?.[lang]!=='string'||!name[lang].trim())throw Error('Missing '+lang+' name for '+ml+' ml');
    }
    previous=ml;
    return Object.freeze({ml,strength,name:Object.freeze({...name}),action:'size_'+ml});
  });
  const order=recipes.find(r=>r.ml===orderMl);
  if(!order||!recipes.some(r=>r.ml===initialMl))throw Error('Unknown volume.json default');
  return {recipes:Object.freeze(recipes),initialMl,order,sizes:Object.freeze(recipes.map(r=>r.ml))};
}

export const {recipes,initialMl,order,sizes}=readVolume(spec);

/** The same detents drive the tick marks, pointer, click and drag.
 * @param {readonly number[]} values */
export function dial(values){
  const last=values.length-1;
  const angles=values.map((_,i)=>last ? (2*i/last-1)*1.067 : 0);
  return {
    angles,
    /** @param {number} index */
    next:index=>values[(index+1)%values.length],
    /** @param {number} index */
    at:index=>values[Math.max(0,Math.min(last,index))],
    /** @param {number} value */
    rotation:value=>-angles[values.indexOf(value)]
  };
}
