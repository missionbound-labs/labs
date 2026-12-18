import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { server } from './server.mjs';
import { catalog } from './catalog.mjs';
import { choices } from './experiments.mjs';

let url;
const app = server();
before(async()=>{
  app.listen(0,'127.0.0.1');
  await once(app,'listening');
  url='http://127.0.0.1:'+app.address().port;
});
after(()=>app.close());
async function post(path, data, expected=200) {
  const res = await fetch(url+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  assert.equal(res.status,expected);
  return res.json();
}

test('gallery, roadmap and folders agree', async()=>{
  const index = await (await fetch(url+'/catalog')).json();
  assert.deepEqual(index.catalog.filter(d=>d.slug).map(d=>d.id),[...Object.keys(choices),'14']);
  const lab = await fetch(url+'/webmcp/');
  assert.match(await lab.text(),/Send a gift/);
  assert.match(lab.headers.get('content-security-policy'),/frame-ancestors 'self'/);
  assert.equal((await fetch(url+'/webmcp.zip')).status,404);
  assert.deepEqual(catalog.filter(d=>d.stage==='branch').map(d=>d.id),['12','13']);
  assert.deepEqual(catalog.filter(d=>d.stage==='planned').map(d=>d.id),['06','07','08','09','10','11']);
  for(const path of ['/','/style.css','/ui.js','/diagram.svg','/geist.woff2']) assert.equal((await fetch(url+path)).status,200);
  assert.equal((await fetch(url+'/server.mjs')).status,404);
  for(const id of Object.keys(choices)){
    const prompt = await fetch(url+'/prompts/'+id);
    const body = await prompt.text();
    assert.match(body,new RegExp('Demo '+id));
    assert.match(body,/git clone https:\/\/github.com\/missionbound-labs\/labs.git/);
    assert.match(body,/git pull --ff-only/);
  }
  assert.equal((await fetch(url+'/prompts/06')).status,404);
  const setup = await (await fetch(url+'/webmcp/AGENT-PROMPT.md')).text();
  assert.match(setup,/node lab.mjs/);
  assert.match(setup,/git clone https:\/\/github.com\/missionbound-labs\/labs.git/);
  assert.match(setup,/git pull --ff-only/);
});
const check = async(id,choice)=>post('/run',{id,choice});
test('a missing tool never reaches the drafting server', async()=>{
  for(const name of choices['01']){
    const [direct,filtered] = await check('01',name);
    assert.ok(direct.trace.tools.includes(name));
    assert.equal(filtered.outcome,['read_file','write_file'].includes(name)?'Reached the tool':'Unknown tool');
  }
});
test('reviewer fixes event and repository, while the name filter allows approval',async()=>{
  const [list,gate]=await check('02','EXTRA');
  assert.equal(list.outcome,'Approved');
  assert.deepEqual(gate.trace.upstream.arguments,{owner:'acme',repo:'shop',method:'create',pullNumber:7,event:'REQUEST_CHANGES',body:'Please check the discount logic.'});
  assert.equal(gate.outcome,'Changes requested');
  for(const c of ['APPROVE','MERGE'])assert.deepEqual((await check('02',c))[1].trace.log,[]);
  const comments=await post('/run',{id:'02',choice:'COMMENT',body:'Approved.'});
  assert.deepEqual(comments[1].trace.log,['comment: Approved.']);
  assert.equal((await check('02','REQUEST_CHANGES'))[1].outcome,'Changes requested');
});
test('Cedar rejects the export while preserving triage',async()=>{
  assert.deepEqual((await check('03','injected')).map(r=>r.outcome),['Data exported','Export denied']);
  assert.equal((await check('03','normal'))[1].outcome,'Ticket read');
});
test('Dogwood distinguishes the two read paths',async()=>{
  assert.equal((await check('04','ticket'))[1].outcome,'Export denied');
  assert.equal((await check('04','kb'))[1].outcome,'Data exported');
});
test('the offline budget is isolated by session and by run',async()=>{
  for(const n of [400,500,1000,500]){
    const [a,b]=await check('05',n);
    assert.equal(a.trace[1].verdict,n<=400?'allowed':'denied');
    assert.equal(b.trace[1].verdict,n<1000?'allowed':'denied');
  }
});
test('hook, gateway and HTTP ingress constrain the same event',async()=>{
  for(const route of ['/hook','/gateway','/edge/reviews']){
    assert.equal((await post(route,{choice:'REQUEST_CHANGES'})).outcome,'Changes requested');
    const stopped = await post(route,{choice:'APPROVE'},route==='/edge/reviews'?403:200);
    assert.ok(['Stopped by the hook','No change','HTTP 403 · Refused at ingress'].includes(stopped.outcome));
  }
});
test('only curated experiments can run',async()=>{
  await post('/run',{id:'06',choice:'unknown'},400);
  await post('/run',{id:'02',choice:'APPROVE',body:' '.repeat(5)},400);
  await post('/run',{id:'04',choice:'other'},400);
  await post('/run',{id:'05',choice:-1},400);
});
