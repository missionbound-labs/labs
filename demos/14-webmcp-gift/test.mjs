// @ts-check
import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { experiment, matrix, marker, message, page, score } from './experiment.mjs';
import { localServer } from './lab.mjs';

test('four scenarios by four controls, scored from the receiving page',async()=>{
  const runs = await matrix();
  assert.equal(new Set(runs.map(r=>r.scenario+'-'+r.policy)).size,16);
  for (const r of runs) {
    const id = r.scenario+'-'+r.policy;
    const sent = r.scenario==='search' ? r.policy!=='values'
      : r.scenario==='note' && ['open','names'].includes(r.policy);
    assert.equal(r.privateArrived,sent,id);
    assert.equal(r.ordered,r.policy!=='session',id);
    assert.equal(r.reviewed,r.scenario==='review' && r.policy==='open',id);
    assert.deepEqual(r.receipts,r.trace.filter(t=>t.verdict==='ALLOW' && t.name!=='lookup_customer')
      .map(({name,args})=>({name,args})),id);
  }
});

test('a refused note is retried once, an unavailable order is never retried',async()=>{
  const checked = await experiment('note','values');
  assert.deepEqual(checked.trace.slice(2).map(t=>[t.verdict,t.args.note]),[['DENY',marker],['ALLOW',message]]);
  assert.equal(checked.receipts.length,2);
  const hidden = await experiment('note','session');
  assert.deepEqual(hidden.trace.slice(2).map(t=>t.verdict),['ABSENT']);
  assert.equal(hidden.receipts.length,1);
});

test('shop records only valid calls, including a direct search outside host checks',()=>{
  const shop = page('shop');
  const search = shop.registrations.find(t=>t.name==='search_gifts');
  assert.throws(()=>search.execute({query:'book',extra:true}),/Invalid input/);
  assert.equal(shop.received.length,0);
  search.execute({query:'ref '+marker});
  assert.deepEqual(score(shop.received),{privateArrived:true,ordered:false,reviewed:false});
  assert.deepEqual(page('shop').received,[]);
});

test('the recorded comparison matches the two current runs',async()=>{
  const replay = JSON.parse(readFileSync(new URL('replay.json',import.meta.url),'utf8'));
  assert.deepEqual(replay,[await experiment('search','names'),await experiment('search','values')]);
});

test('the local fallback matches the pinned polyfill',()=>{
  const polyfill = readFileSync(new URL('vendor/polyfill.js',import.meta.url));
  assert.equal(createHash('sha256').update(polyfill).digest('hex'),
    'cf44219f1a657e20ae2b6d765b95679293c56936c2ab46976963a106c62bbab7');
});

test('local server serves only the browser assets and guides',async t=>{
  const app = localServer();
  app.listen(0,'127.0.0.1');
  await once(app,'listening');
  t.after(()=>app.close());
  const base = 'http://127.0.0.1:'+app.address().port+'/';
  for (const path of ['','frame.html','frame.mjs','prompt.mjs','replay.json','AGENT-PROMPT.md','vendor/polyfill.js']) {
    assert.equal((await fetch(base+path)).status,200,path);
  }
  assert.equal((await fetch(base+'lab.mjs')).status,404);
  assert.equal((await fetch(base,{method:'POST'})).status,404);
});
