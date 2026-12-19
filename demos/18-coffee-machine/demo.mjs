// @ts-check
import {initial,page,execute,update,policy,complete} from './machine.mjs';
const s=initial(),order={ml:80,strength:3};
execute(s,'power_on',0);
console.log('Human turned the machine on.');
for(let now=1000;now<20000&&!complete(s,order);now+=1000){
  update(s,now);
  const id=policy(page(s),order);
  if(id){console.log('Local agent:',id);execute(s,id,now)}
}
console.log(page(s));
if(!complete(s,order))throw Error('Order incomplete');
