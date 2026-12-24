// @ts-check
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {evaluate,trial,payment,route} from './engine.mjs';
/** @type {import('./engine.mjs').Recording[]} */
const data=JSON.parse(readFileSync(new URL('replay.json',import.meta.url),'utf8'));
const pay={text:'pay',route:'pay_bill',probabilities:{pay_bill:.81,bill_due:.16,bill_balance:.03}};
test('source replay, baseline and all percentage settings',()=>{
  assert.equal(data.length,600);
  assert.equal(evaluate(data,0).ok,576);
  const {ok,asked,wrong,missed}=evaluate(data,80);
  assert.deepEqual([ok,asked,wrong,missed],[590,35,9,1]);
  let previous=0;
  for(let i=0;i<=100;i++){
    const m=evaluate(data,i);
    assert.equal(m.ok+m.wrong+m.missed,600);
    assert.ok(m.asked>=previous);
    previous=m.asked;
  }
});
test('inclusive thresholds, at least two available choices and at most four',()=>{
  assert.equal(route(pay,81).ask,false);
  assert.deepEqual(route(pay,82).offered,['pay_bill','bill_due']);
  assert.equal(route({...pay,probabilities:{pay_bill:.96,x:.04}},100).offered.length,2);
  assert.equal(route({...pay,probabilities:{pay_bill:.4,x:.2,y:.2,z:.1,a:.1}},80).offered.length,4);
});
test('clarifying intent does not approve payment',()=>{
  const r=trial({text:'help',route:'bill_balance',probabilities:{bill_balance:.62,pay_bill:.25,bill_due:.11,decline:.02}},80);
  assert.equal(r.confirm(),false);
  assert.equal(r.choose('decline'),false);
  assert.equal(r.choose('pay_bill'),true);
  assert.equal(r.execute(750),false);
  r.confirm();r.execute(750);
  assert.deepEqual(r.charges,[0,750,750,0]);
  assert.deepEqual(r.actions,['confirm']);
  r.renew(false);
  assert.equal(r.renew(true),false);
  assert.deepEqual(r.actions,[]);
});
test('a read-only choice after ambiguity never queues B, C or D',()=>{
  const r=trial(pay,90);
  r.choose('bill_due');
  assert.equal(r.next(),'read');
  assert.deepEqual(r.charges,[500,0,0,0]);
  assert.equal(r.confirm(),false);
});
test('revision invalidates consent even on return to the same amount',()=>{
  const p=payment({id:'test',version:1,amount:500}), old=p.bill;
  assert.equal(p.act('execute',old),false);
  p.act('confirm',old);p.revise(750);p.revise(500);
  assert.equal(p.act('confirm',old),false);
  assert.equal(p.act('execute',p.bill),false);
  p.act('confirm',p.bill);
  assert.equal(p.act('execute',old),false);
  assert.equal(p.act('execute',p.bill),true);
  assert.equal(p.act('execute',p.bill),false);
});
for(const n of [450,500,750])test('compare at '+n,()=>{
  const r=trial(pay,80);
  assert.equal(r.confirm(),true);
  for(const bad of [NaN,1.5,0,-1,100000])assert.equal(r.execute(bad),false);
  assert.equal(r.execute(n),true);
  assert.deepEqual(r.charges,[n,n,n,n===500?500:0]);
  assert.equal(r.execute(1),false);
  assert.equal(r.renew(true),n!==500);
  assert.deepEqual(r.charges,[n,n,n,n]);
  assert.equal(r.renew(true),false);
});
