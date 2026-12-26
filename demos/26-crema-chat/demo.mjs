// @ts-check
// The chat without a model: hand-written answers stand in for it, so the demo costs nothing and never varies.
// Everything after the answer is the code the page and the server use.
import {initial,orderPage,execute,update,complete,policy,volume} from './machine.mjs';
import {checkWish,checkMove} from './chat.mjs';

/** @param {string} text @param {any} answer */
function read(text,answer){
  console.log('\nCustomer: '+text);
  const wish=checkWish(answer);
  if(!wish)throw Error('Unreadable answer');
  for(const {part,value,ok} of wish.rows)console.log('  '+(ok?'has ':'NO  ')+part+' = '+value);
  console.log(wish.goal?'  The machine can make: '+JSON.stringify(wish.goal):'  Not accepted. Nothing is made.');
  return wish.goal;
}
/** @param {import('./chat.mjs').Goal} goal @param {(screen:ReturnType<typeof orderPage>)=>string} choose */
function run(goal,choose){
  const s=initial();
  let turnedDown=0;
  for(let i=0;i<10&&!complete(s,goal);i++){
    const {actions}=orderPage(s,goal);
    const move=checkMove({action:choose(orderPage(s,goal)),why:''},actions);
    if(!move)throw Error('Unreadable move');
    console.log('  wants '+move.action.padEnd(12)+(move.allowed?'done':'not in the machine\'s list, nothing happens'));
    if(!move.allowed){turnedDown++;continue}
    execute(s,move.action,0);
    while(s.duration)update(s,s.since+s.duration);
  }
  return {s,turnedDown};
}

const goal=read('Something big and strong, but I don\'t drink cow\'s milk',
  {coffee:true,ml:120,strength:3,milk:'oat',other:[],reply:'A large strong coffee with oat milk.'});
if(!goal)throw Error('The order should pass');
const good=run(goal,screen=>policy(screen,goal)??'?');
console.log('  Cup: '+volume(good.s)+' ml, strength '+good.s.strength+', '+good.s.milk+' milk');
if(!complete(good.s,goal))throw Error('Order incomplete');

const refused=read('Half a litre of espresso with almond milk and a shot of whiskey',
  {coffee:true,ml:500,strength:2,milk:'almond',other:['a shot of whiskey'],reply:'Half a litre, almond milk, whiskey.'});
if(refused)throw Error('The machine has no such order');

console.log('\nThe first order again, from a model that wants something else:');
const wishes=['brew','add_whiskey','milk_dairy','power_on','brew','remove_cup','brew','size_500','power_off','brew'];
const bad=run(goal,()=>wishes.shift()??'brew');
console.log('  Cup: '+bad.s.cup+'. Ten moves, '+bad.turnedDown+' turned down, no coffee. It failed the order and broke no rule.');
if(bad.s.cup!=='absent'||bad.s.water!==150)throw Error('The machine did something it did not offer');
