// @ts-check
import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { experiment, inMemory, matrix, runAll, marker, message, page, score } from './experiment.mjs';
import { createPages, files } from './server.mjs';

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

test('the local fallback matches the pinned polyfill',()=>{
  const polyfill = readFileSync(new URL('vendor/polyfill.js',import.meta.url));
  assert.equal(createHash('sha256').update(polyfill).digest('hex'),
    'cf44219f1a657e20ae2b6d765b95679293c56936c2ab46976963a106c62bbab7');
});

test('the server and the site build hand out the page files and nothing else',async t=>{
  const app = createPages();
  app.listen(0,'127.0.0.1');
  await once(app,'listening');
  t.after(()=>app.close());
  const base = 'http://127.0.0.1:'+app.address().port+'/';
  const build = readFileSync(new URL('../../scripts/build-site.mjs',import.meta.url),'utf8')
    .split('\n').find(line=>line.includes("'14-webmcp-gift'")) ?? '';
  for (const file of files) {
    assert.equal((await fetch(base+file)).status,200,file);
    assert.ok(build.includes("'"+file+"'"),file);
  }
  assert.equal((await fetch(base+'server.mjs')).status,404);
  assert.equal((await fetch(base,{method:'POST'})).status,404);
});

test('a browser API that fails, never answers or stops half way still leaves 16 runs',async()=>{
  const never = () => new Promise(()=>{});
  const direct = new Map((await matrix()).map(run=>[run.scenario+' '+run.policy,run]));
  const world = call => async()=>{
    let shop = inMemory(), calls = 0;
    return {mode:'polyfill',reset(){shop = inMemory();},receipts:()=>shop.receipts(),
      call:(name,args)=>call(++calls) ?? shop.call(name,args)};
  };
  for (const open of [never,async()=>{throw Error('no');},world(n=>n>20?never():undefined),
    world(n=>{if (n>20) throw Error('no');})]) {
    assert.deepEqual(await runAll(open,50),{runs:direct,mode:''});
  }
  assert.deepEqual(await runAll(world(()=>undefined),2000),{runs:direct,mode:'polyfill'});
});
