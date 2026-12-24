// @ts-check
import test from 'node:test';
import assert from 'node:assert/strict';
import {scenario,closest,gap,observe,forward} from './world.mjs';
import {createMatch,stats,menu,respond,timeout} from './engine.mjs';
import net from './weights.json' with {type:'json'};
import {makeShift,start,available,arrivals,release,last,step,windowSize,params,replay,horizon} from './capacity.mjs';
import {measure,policies,summarize,testSeeds,fidelity,freshSeeds} from './benchmark.mjs';
import {rules,counts,points,terms} from './scorecard.mjs';
import policy from './policy.json' with {type:'json'};
import {duration} from './world.mjs';

test('capacity masks offer every and only geometrically valid choice',()=>{
  for(const seed of [300000,300001,300043]){
    const shift=makeShift(seed);
    const s=start(shift);
    for(;s.now<=last;s.now+=step){
      arrivals(s,shift);
      const expected=[];
      for(const f of s.queue.slice(0,windowSize)){
        for(const lane of [1,0,2]){
          const path={...f,start:s.now,lane};
          if(![...s.flights,...shift.storms].some(b=>closest(path,b).unsafe))expected.push(path);
          else assert.throws(()=>release(s,shift,path),/kernel/);
        }
      }
      const options=available(s);
      assert.deepEqual(options.map(o=>o.path),expected);
      if(options.length)release(s,shift,options[0].path);
    }
  }
});
test('shared gate rejects invalid, late, duplicate and out-of-window entries',()=>{
  const day=makeShift(300000),s=start(day);
  arrivals(s,day);
  const f=available(s)[0].path;
  assert.throws(()=>release(s,day,{...f,lane:4}));
  assert.throws(()=>release(s,day,s.queue[windowSize]));
  assert.throws(()=>release(s,day,{...f,start:step}));
  release(s,day,f);
  assert.throws(()=>release(s,day,s.queue[0]));
  s.now=step;
  assert.throws(()=>release(s,day,{...f,start:step}));
  s.now=last+step;
  assert.throws(()=>release(s,day,{...s.queue[0],start:s.now}));
});
test('each controller replays the same demand with one release per slot',()=>{
  const day=makeShift(300001);
  for(const player of policies){
    const s=replay(day,player);
    assert.equal(new Set(s.flights.map(f=>f.start)).size,s.flights.length);
    assert.ok(s.flights.every(f=>f.start>=f.at&&f.start+duration<=horizon));
    assert.deepEqual([...s.queue,...s.flights].map(f=>f.id).sort(),day.tickets.map(f=>f.id));
    assert.deepEqual(s.events,replay(day,player).events);
  }
});
test('checkpoint is selected by validation and all held-out shifts pass the trajectory audit',()=>{
  assert.equal(policy.weights.length,params);
  assert.notDeepEqual(policy.initial,policy.weights);
  assert.equal(policy.chosen,policy.history.reduce((a,b)=>b.value>a.value?b:a).epoch);
  const rows=testSeeds.map(seed=>measure(seed));
  const results=summarize(rows);
  assert.equal(results.length,6);
  assert.ok(results.every(r=>r.violations===0));
  for(const r of results)assert.equal(r.wins+r.ties+r.losses,100);
  assert.deepEqual(results.map(r=>r.mean),[36.33,35.71,36.43,39.37,34.25,39.11]);
  assert.deepEqual(rows[0].map(r=>r.exits),[44,41,36,36,31,41]);
  assert.deepEqual(rows[1].map(r=>r.exits),[36,33,34,39,38,36]);
  const {matches,choices}=fidelity(rows);
  assert.deepEqual([matches,choices],[3197,3499]);
  assert.equal(new Set(freshSeeds).size,1000);
  assert.ok(freshSeeds.every(seed=>seed>=4100000000&&seed<2**32));
});
test('six displayed rules reproduce scores at the first disagreement',()=>{
  const day=makeShift(testSeeds[0]),s=start(day);
  arrivals(s,day);
  const teacher=replay(day,policies[3]),student=replay(day,rules);
  assert.deepEqual(teacher.flights[0],student.flights[0]);
  release(s,day,teacher.flights[0]);
  s.now=step;arrivals(s,day);
  const options=available(s);
  assert.equal(terms.length,6);
  for(const a of options){
    const v=counts(a);
    assert.equal(rules.score(a),terms.reduce((n,t)=>n+points[t.index]*v[t.index],0));
  }
  for(const [index,run] of [teacher,student].entries()){
    const f=run.flights[1];
    const choice=options.find(a=>a.path.id===f.id&&a.path.lane===f.lane);
    assert.ok(choice);
    assert.equal(rules.score(choice),[-4,-3][index]);
  }
});

test('continuous motion includes endpoints, turn points and timed storms',()=>{
  const a={id:'A',at:0,start:0,entry:1,lane:1,exit:1,east:true};
  const b={...a,id:'B',east:false};
  const hit=closest(a,b);
  assert.equal(hit.time,18);
  assert.equal(hit.distance,0);
  assert.equal(hit.unsafe,true);
  assert.equal(closest(a,{...b,start:36}).unsafe,true);
  assert.equal(closest(a,{...b,start:37}).distance,Infinity);
  const storm={x:330,y:150,from:17,to:19,r:gap};
  assert.equal(closest(a,storm).unsafe,true);
  assert.equal(closest(a,{...storm,y:150+gap}).unsafe,false);
  assert.equal(closest(a,{...storm,from:30,to:50}).unsafe,false);
  assert.equal(observe(a,{...storm,from:40,to:60}),null);
});
function fork(){
  const day=scenario(2),match=createMatch(day);
  for(let i=0;i<11;i++)match.advance();
  return {day,match,s:match.sectors[3]};
}
test('one real classifier miss gives four different responses',()=>{
  const {day,match,s}=fork();
  const [algorithm,network,guard]=match.sectors;
  assert.equal(algorithm.flights[2].lane,0);
  const f=network.flights[2],b=network.flights[0];
  const x=observe(f,b);
  assert.ok(x);
  assert.ok(forward(net,x).risk<.5);
  assert.ok(closest(f,b).unsafe);
  assert.equal(f.lane,1);
  assert.equal(guard.next,2);
  assert.equal(guard.blocks,1);
  assert.deepEqual(s.pending?.path,f);
  assert.deepEqual(menu(s,day).map(o=>!!o.blocked),[false,true,true]);
  assert.equal(stats(network,day).violations,0);
  while(network.now<24)match.advance();
  assert.ok(stats(network,day).violations>0);
});
test('only a currently available route can resolve an open handoff once',()=>{
  const {day,match,s}=fork();
  for(const lane of [1,2,3,-2,0.5])assert.throws(()=>respond(s,day,'M103',lane));
  assert.throws(()=>respond(s,day,'M104',0));
  assert.throws(()=>respond(match.sectors[2],day,'M103',0));
  assert.equal(s.next,2);
  respond(s,day,'M103',0);
  assert.equal(s.next,3);
  assert.equal(s.answers,1);
  assert.throws(()=>respond(s,day,'M103',0));
  assert.equal(match.sectors[2].next,2);
});
test('an expired handoff or a manual hold keeps the aircraft outside',()=>{
  for(const manual of [false,true]){
    const {day,match,s}=fork();
    if(manual)respond(s,day,'M103',-1);
    for(let i=0;i<(manual?3:timeout);i++)match.advance();
    assert.equal(s.next,2);
    assert.equal(s.timeouts,manual?0:1);
    assert.equal(s.pending,null);
    assert.throws(()=>respond(s,day,'M103',0));
  }
});
for(const variant of [0,1,2])test('scenario '+variant+' preserves demand and enforces geometry through completion',()=>{
  const day=scenario(variant);
  assert.deepEqual(day,scenario(variant));
  const match=createMatch(day),interactive=createMatch(day);
  for(const run of [match,interactive]){
    while(!run.finished()){
      const s=run.sectors[3];
      assert.ok(s.now<600);
      if(run===interactive&&s.pending){
        const option=menu(s,day).find(o=>!o.blocked);
        respond(s,day,s.pending.path.id,option?.path.lane??-1);
      }
      run.advance();
    }
    for(const s of run.sectors){
      assert.deepEqual(s.flights.map(({lane,start,...f})=>f),day.tickets);
      assert.ok(s.flights.every(f=>f.start>=f.at));
      const r=stats(s,day);
      assert.equal(r.waiting,0);
      assert.equal(r.exited,day.tickets.length);
      if(s.mode===1){assert.ok(r.violations>0);continue}
      assert.equal(r.violations,0);
      for(const [i,f] of s.flights.entries()){
        for(const other of [...s.flights.slice(0,i),...day.storms])assert.ok(!closest(f,other).unsafe);
      }
    }
  }
  assert.ok(match.sectors[3].timeouts>0);
  assert.ok(interactive.sectors[3].answers>0);
  for(let i=0;i<3;i++)assert.deepEqual(match.sectors[i].events,interactive.sectors[i].events);
});
