// @ts-check
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { desk } from './desk.mjs';
import { compile, template } from './design.mjs';
import { run } from './run.mjs';

const types = /** @type {Record<string,string>} */({
  'builder.html':'text/html','builder.css':'text/css','builder.mjs':'text/javascript','graph.mjs':'text/javascript',
  'hyper-ui.mjs':'text/javascript','hyper.css':'text/css',
  'index.html':'text/html','lab.css':'text/css','browser.mjs':'text/javascript',
  'AGENT-PROMPT.md':'text/plain','README.md':'text/plain'
});

/** @param {import('node:http').IncomingMessage} req */
async function read(req) {
  let size=0;
  const chunks=[];
  for await (const chunk of req) {
    size+=chunk.length;
    if (size>262144) throw RangeError();
    chunks.push(chunk);
  }
  const input=JSON.parse(Buffer.concat(chunks).toString());
  if (!input || typeof input!=='object' || Array.isArray(input)) throw RangeError();
  return input;
}

/** Only mount on loopback. A fresh desk per tab and a bounded pool of model requests.
 * @param {Parameters<typeof desk>[0]} [model] */
export function airline(model) {
  /** @type {Map<string,ReturnType<typeof run>>} */
  const desks=new Map();
  let active=0;
  /** @param {import('node:http').IncomingMessage} req @param {import('node:http').ServerResponse} res */
  return async (req,res,prefix='/')=>{
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
    const host=req.headers.host;
    /** @param {number} code @param {object} data */
    const send=(code,data)=>res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'}).end(JSON.stringify(data));
    if (!['127.0.0.1','localhost'].some(h=>host===h+':'+req.socket.localPort)) return send(403,{error:'Loopback only'});
    const path=req.url?.slice(prefix.length) || 'index.html';
    if (req.method==='GET' && path==='api/template') return send(200,template());
    if (req.method==='GET' && Object.hasOwn(types,path)) {
      return res.writeHead(200,{'Content-Type':types[path]+'; charset=utf-8'}).end(readFileSync(new URL(path,import.meta.url)));
    }
    if (req.method!=='POST' || !['api/start','api/check','api/turn','api/approve','api/mode','api/close','api/wallet'].includes(path)) return send(404,{error:'Unknown route'});
    if (req.headers.origin!=='http://'+host || req.headers['content-type']!=='application/json') {
      return send(403,{error:'Local browser only'});
    }
    try {
      const input=await read(req);
      if (path==='api/start' || path==='api/check') {
        const built=path==='api/check' || Object.hasOwn(input,'draft') ? compile(input.draft) : undefined;
        if (built?.errors.length) return send(422,{error:built.errors[0],errors:built.errors});
        if (path==='api/check') return send(200,{errors:[]});
        if(!built && input.mode && input.mode!=='direct')throw RangeError();
        const agent=run(desk(model,built && 'design' in built ? built.design : undefined));
        const state=await agent.start(input.mode);
        if(res.destroyed){await agent.close();return;}
        if (desks.size>=64) {
          const oldest=[...desks.values()].find(d=>!d.busy);
          if(!oldest){await agent.close();return send(429,{error:'All sessions busy'});}
          desks.delete(oldest.id);
          void oldest.close();
        }
        desks.set(state.id,agent);
        return send(200,state);
      }
      const agent=desks.get(input.id);
      if (!agent) return send(410,{error:'This session has ended. Start a new desk.'});
      if(path==='api/close'){
        desks.delete(agent.id);
        await agent.close();
        return send(200,{closed:true});
      }
      if(path!=='api/turn' && path!=='api/wallet')return send(200,await agent.request(path.slice(4),input));
      if (active>=2) return send(429,{error:'Two requests are already running. Try again shortly.'});
      active++;
      try { return send(200,await agent.request(path.slice(4),input)); }
      finally { active--; }
    } catch (err) {
      if (err instanceof RangeError || err instanceof SyntaxError) return send(400,{error:'Invalid or stale request. Check the current quote or reset.'});
      const msg=err instanceof Error && /^(Decisions API |Simulator |WebMCP |Codex |Sign in |Update Codex|This lab requires|Invalid model response|Malformed proposal)/.test(err.message)
        ? err.message : 'No usable model response. Check Codex CLI and retry.';
      return send(502,{error:msg});
    }
  };
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const handler=airline();
  const port=Number(process.env.PORT || 8012);
  createServer((req,res)=>handler(req,res)).listen(port,'127.0.0.1',()=>{
    console.log('Live airline desk · http://127.0.0.1:'+port+'/');
  });
}
