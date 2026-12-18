import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { catalog } from './catalog.mjs';
import { choices, run, review } from './experiments.mjs';
import { serveLab } from '../demos/14-webmcp-gift/lab.mjs';
import { airline } from '../demos/12-chat-is-a-gui/server.mjs';
import { checkDraft, starter } from './cedar-workshop.mjs';
import { runLayers } from './layers.mjs';
import { refundPaths, refundService } from './refund.mjs';

const types = {
  'desk.css':'text/css','scenes.mjs':'text/javascript','desk.mjs':'text/javascript','flow.mjs':'text/javascript',
  'index.html':'text/html','ui.js':'text/javascript','learn.mjs':'text/javascript',
  'calibrate.mjs':'text/javascript','speech.mjs':'text/javascript','style.css':'text/css','geist.woff2':'font/woff2',
  'geist-license.txt':'text/plain','diagram.svg':'image/svg+xml'
};
const files = new Map(Object.entries(types).map(([file,type])=>[
  file==='index.html'?'/':'/'+file, [type,readFileSync(new URL('./public/'+file,import.meta.url))]
]));

for (const {id,slug} of catalog) {
  if (slug && choices[id]) files.set('/prompts/'+id, ['text/plain; charset=utf-8',
    readFileSync(new URL('../demos/'+slug+'/AGENT-PROMPT.md',import.meta.url))]);
}

async function readInput(req, limit=2048) {
  const chunks = [];
  let total = 0;
  for await (const buf of req) {
    total += buf.length;
    if (total > limit) throw RangeError();
    chunks.push(buf);
  }
  const input = JSON.parse(Buffer.concat(chunks).toString());
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw RangeError();
  if (input.body !== undefined && (typeof input.body !== 'string' || !input.body.trim() || input.body.length > 160)) throw RangeError();
  return input;
}

// Minimal host with an event handler. This demo owns only calls made through this host.
async function harness(event, before) {
  const decision = before({tool:'pull_request_review_write', event});
  if (!decision.allow) return { outcome:'Stopped by the hook', trace:{event, decision, dispatched:false} };
  const result = await review('direct',event);
  return {...result,trace:{decision,dispatched:true,...result.trace}};
}

export function server() {
  const liveDesk = airline();
  const refund = refundService();
  let busy = 0;
  return createServer(async (req,res)=>{
    res.setHeader('Content-Security-Policy',"default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Cache-Control','no-store');
    const send = (status,data) => res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'}).end(JSON.stringify(data));
    const host = req.headers.host;
    if (!['127.0.0.1','localhost'].some(h=>host===h+':'+req.socket.localPort)) return send(403,{error:'Local preview only'});
    if (req.method==='GET' && files.has(req.url)) {
      const [type,data] = files.get(req.url);
      return res.writeHead(200,{'Content-Type':type}).end(data);
    }
    if (req.url.startsWith('/webmcp/')) return serveLab(req,res,'/webmcp/');
    if (req.url.startsWith('/airline/')) return liveDesk(req,res,'/airline/');
    if (req.method==='GET' && req.url==='/catalog') return send(200,{catalog,choices});
    if (req.method==='GET' && req.url==='/learn/cedar') return send(200,starter);
    if (req.method!=='POST' || !['/run','/hook','/edge/reviews','/gateway','/learn/cedar','/learn/layers',...refundPaths].includes(req.url)) return send(404,{error:'Unknown route'});
    if (req.headers['content-type']!=='application/json' || (req.headers.origin && req.headers.origin!=='http://'+host)) return send(403,{error:'Same origin JSON only'});
    if (busy>=4) return send(429,{error:'All runners are busy. Try again.'});
    busy++;
    try {
      if (refundPaths.includes(req.url)) return send(200,refund(req.url,await readInput(req)));
      if (req.url==='/learn/cedar') {
        const {rule} = await readInput(req, 8192);
        return send(200, await checkDraft(rule));
      }
      const {id,choice,body} = await readInput(req);
      if (req.url==='/learn/layers') return send(200,runLayers(id,choice));
      if (req.url==='/run') return send(200,await run(id,choice,body));
      if (!['APPROVE','REQUEST_CHANGES'].includes(choice)) throw RangeError();
      if (req.url==='/hook') return send(200,await harness(choice,({event})=>({allow:event==='REQUEST_CHANGES'})));
      if (req.url==='/gateway') return send(200,await review('gateway', choice));
      // Route-level ingress check in front of the in-memory review service.
      if (choice!=='REQUEST_CHANGES') return send(403,{outcome:'HTTP 403 · Refused at ingress',trace:{event:choice,forwarded:false}});
      return send(200,await review('direct',choice));
    } catch (e) {
      if (e instanceof RangeError || e instanceof SyntaxError) return send(400,{error:'Invalid experiment input'});
      console.error(e);
      send(500,{error:'The runner failed. Check the local server log.'});
    } finally { busy--; }
  });
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const app = server();
  app.listen(Number(process.env.PORT ?? 8943),'127.0.0.1',()=>console.log('Missionbound Labs · http://127.0.0.1:'+app.address().port+'/'));
}
