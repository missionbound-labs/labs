// @ts-check
import test from 'node:test';
import assert from 'node:assert/strict';
import {schedule,shift,openShop,step,available,dispatch,done,recipes,inputs} from './cafe.mjs';
import net from './cafe-weights.json' with {type:'json'};

test('Café | both shops get the same tickets on the same ticks and account for each exactly once',()=>{
  assert.equal(net.hidden.length,8);
  assert.equal(net.output.length,8);
  for(const row of net.hidden)assert.equal(row.length,inputs+1);
  for(const flow of [10,13,16])for(let seed=1;seed<=5;seed++){
    const day=schedule(seed,flow);
    assert.deepEqual(schedule(seed,flow),day);
    const a=openShop(),b=openShop();
    while(!done(a,day)||!done(b,day)){
      step(a,day,null);step(b,day,net);
      assert.equal(a.now,b.now);
      assert.ok(a.now<=Math.max(...day.map(t=>t.until)));
      assert.equal(a.guests.length,b.guests.length);
      for(const shop of [a,b]){
        assert.equal(shop.served+shop.lost+shop.queue.length,shop.guests.length);
        assert.ok(shop.queue.every(g=>g.ticket.until>shop.now&&g.status==='waiting'));
        assert.ok(shop.guests.every((g,i)=>g.ticket===day[i]&&g.ticket.at<=shop.now));
        if(shop.job)assert.deepEqual(available(shop),[]);
      }
    }
    for(const shop of [a,b]){
      const serviced=shop.guests.filter(g=>g.status==='served');
      assert.ok(serviced.every(g=>g.coffee&&g.oven&&g.end<=g.ticket.until));
      assert.equal(shop.money,serviced.reduce((sum,g)=>sum+recipes[g.ticket.recipe].price,0));
      assert.equal(shop.wait,serviced.reduce((sum,g)=>sum+g.end-g.ticket.at,0));
    }
  }
});
test('Café | rejecting an early handoff, a double booking and work on an expired order',()=>{
  const s=openShop(),tickets=[{id:1,at:0,until:4,recipe:3}];
  step(s,tickets,null);
  assert.throws(()=>dispatch(s,{kind:'oven',id:1}));
  while(s.now<4)step(s,tickets,null);
  assert.ok(s.coffee);
  assert.equal(s.lost,1);
  assert.throws(()=>dispatch(s,{kind:'serve',id:1}));
  assert.equal(s.money,0);
  const ready=openShop();
  ready.guests=ready.queue=[{ticket:tickets[0],coffee:false,oven:false,status:'waiting',end:-1}];
  assert.throws(()=>dispatch(ready,{kind:'serve',id:1}));
});
test('Café | the first different decision is reproducible from the same state',()=>{
  const a=openShop(),day=schedule(1);
  for(let t=0;t<20;t++)step(a,day,null);
  const b=structuredClone(a);
  step(a,day,null);step(b,day,net);
  assert.deepEqual([a.job?.kind,a.job?.id],['serve',1]);
  assert.deepEqual([b.job?.kind,b.job?.id],['oven',4]);
  assert.deepEqual(shift(day,net),shift(day,net));
  assert.ok(shift(day,net).served>shift(day,null).served);
  const quiet=schedule(2,16);
  assert.ok(shift(quiet,null).served>shift(quiet,net).served);
});
