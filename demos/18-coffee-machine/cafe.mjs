// @ts-check
import {say} from './lang.mjs';
// One tick is one simulated second. No clock, random draws or rendering inside step().
export const recipes=[
  {name:say('Espresso','Эспрессо'),coffee:11,oven:0,price:10},
  {name:say('Cappuccino','Капучино'),coffee:17,oven:0,price:15},
  {name:say('Croissant','Круассан'),coffee:0,oven:14,price:12},
  {name:say('Coffee and croissant','Кофе и круассан'),coffee:13,oven:14,price:22}
];
export const positions={oven:114,coffee:297,serve:470};
export const kinds=/** @type {const} */ (['coffee','oven','serve']);
/** @typedef {typeof kinds[number]} Kind */
/** @typedef {{id:number,at:number,until:number,recipe:number}} Ticket */
/** @typedef {{ticket:Ticket,coffee:boolean,oven:boolean,end:number,status:'waiting'|'served'|'lost'}} Guest */
/** @typedef {{id:number,kind:Kind}} Choice */
/** @typedef {Choice & {start:number,finish:number,from:number,work:number}} Job */
/** @typedef {{id:number,start:number,finish:number}} Cycle */
/** @typedef {{now:number,guests:Guest[],queue:Guest[],x:number,job:Job|null,coffee:Cycle|null,oven:Cycle|null,served:number,lost:number,wait:number,money:number}} Shop */
/** @typedef {{hidden:number[][],output:number[]}} Policy */

/** @param {number} seed */
export function random(seed){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}
/** @param {number} seed @param {number} [interval] */
export function schedule(seed,interval=13){
  const draw=random(seed);
  let at=0;
  return Object.freeze(Array.from({length:24},(_,i)=>{
    if(i)at+=i===1?3:i===2?4:Math.max(3,Math.round(interval*(.42+draw()*1.18)));
    const recipe=i===0?3:Math.floor(draw()*recipes.length);
    const patience=36+Math.floor(draw()*40)+(recipe===3?12:0);
    return Object.freeze({id:i+1,recipe,at,until:at+patience});
  }));
}
/** @returns {Shop} */
export function openShop(){
  return {now:-1,guests:[],queue:[],x:positions.serve,job:null,coffee:null,oven:null,served:0,lost:0,wait:0,money:0};
}
/** @param {Shop} shop */
export function available(shop){
  /** @type {Choice[]} */
  const options=[];
  if(shop.job)return options;
  for(const g of shop.queue){
    const id=g.ticket.id;
    if(g.coffee&&g.oven)options.push({id,kind:'serve'});
    if(!g.coffee&&!shop.coffee)options.push({id,kind:'coffee'});
    if(!g.oven&&!shop.oven)options.push({id,kind:'oven'});
  }
  return options;
}
/** @param {number} from @param {Kind} kind */
export const walk=(from,kind)=>Math.ceil(Math.abs(positions[kind]-from)/185);
/** @param {Shop} shop @param {Choice} choice */
export function dispatch(shop,{id,kind}){
  if(!available(shop).some(a=>a.id===id&&a.kind===kind))throw Error('Unavailable task');
  const work=shop.now+walk(shop.x,kind);
  shop.job={id,kind,from:shop.x,start:shop.now,work,finish:work+(kind==='serve'?3:2)};
}

export const inputs=12;
/** @param {Shop} shop @param {Choice} a */
function features(shop,a){
  const g=shop.guests[a.id-1],t=g.ticket,r=recipes[t.recipe];
  const eta=(/** @type {'coffee'|'oven'} */ k)=>{
    const cycle=shop[k];
    return g[k]?0:cycle?.id===a.id?cycle.finish-shop.now:r[k]+3;
  };
  const remaining=t.until-shop.now;
  const prep=Math.max(eta('coffee'),eta('oven'));
  return [Number(a.kind==='serve'),Number(a.kind==='coffee'),Number(a.kind==='oven'),
    (shop.now-t.at)/(t.until-t.at),remaining/60,(remaining-prep-4)/35,prep/20,
    walk(shop.x,a.kind)/2,Number(r.coffee>0&&r.oven>0),Number(g.coffee||g.oven),
    r.price/22,shop.queue.length/6];
}
/** @param {Policy} net @param {number[]} x */
function score(net,x){
  let total=0;
  for(let i=0;i<net.hidden.length;i++){
    const w=net.hidden[i];
    let v=w[inputs];
    for(let j=0;j<inputs;j++)v+=x[j]*w[j];
    total+=Math.tanh(v)*net.output[i];
  }
  return total;
}
// FIFO with stable coffee-before-oven tie breaking. Both policies see the same menu.
/** @param {Shop} shop @param {Policy|null} net */
export function decide(shop,net){
  const menu=available(shop);
  if(!net)return menu[0];
  let best=-Infinity,choice;
  for(const a of menu){
    const value=score(net,features(shop,a));
    if(value>best){choice=a;best=value}
  }
  return choice;
}
/** @param {Shop} shop @param {readonly Ticket[]} stream @param {Policy|null} net */
export function step(shop,stream,net){
  const now=++shop.now;
  const job=shop.job;
  if(job&&job.finish===now){
    shop.x=positions[job.kind];shop.job=null;
    const guest=shop.guests[job.id-1];
    if(guest.status==='waiting'){
      const r=recipes[guest.ticket.recipe];
      if(job.kind==='serve'){
        guest.end=now;guest.status='served';shop.served++;
        shop.money+=r.price;shop.wait+=now-guest.ticket.at;
      }else{
        shop[job.kind]={id:job.id,start:now,finish:now+r[job.kind]};
      }
    }
  }
  for(const kind of /** @type {const} */ (['coffee','oven'])){
    const cycle=shop[kind];
    if(cycle&&cycle.finish===now){
      const g=shop.guests[cycle.id-1];
      if(g.status==='waiting')g[kind]=true;
      shop[kind]=null;
    }
  }
  for(const g of shop.queue){
    if(g.status==='waiting'&&now>=g.ticket.until){g.end=now;g.status='lost';shop.lost++}
  }
  shop.queue=shop.queue.filter(g=>g.status==='waiting');
  while(stream[shop.guests.length]?.at===now){
    const ticket=stream[shop.guests.length],r=recipes[ticket.recipe];
    /** @type {Guest} */
    const g={ticket,coffee:!r.coffee,oven:!r.oven,end:-1,status:'waiting'};
    shop.guests.push(g);shop.queue.push(g);
  }
  if(!shop.job){
    const action=decide(shop,net);
    if(action)dispatch(shop,action);
  }
}
/** @param {Shop} shop @param {readonly Ticket[]} stream */
export function done(shop,stream){
  return shop.served+shop.lost===stream.length;
}
/** @param {readonly Ticket[]} stream @param {Policy|null} net */
export function shift(stream,net){
  const shop=openShop();
  while(!done(shop,stream))step(shop,stream,net);
  return shop;
}
