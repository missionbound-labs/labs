// @ts-check
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const assets = ['index.html','lab.css','experiment.mjs','view.mjs','browser.mjs',
  'frame.html','frame.mjs','prompt.mjs','vendor/polyfill.js','replay.json','README.md','AGENT-PROMPT.md'];
const types = {html:'text/html',css:'text/css',js:'text/javascript',mjs:'text/javascript',
  json:'application/json',md:'text/plain'};
const bytes = name => readFileSync(new URL(name,import.meta.url));

export function serveLab(req,res,base='/') {
  const url = req.url.split('?')[0];
  const name = url === base ? 'index.html' : url.slice(base.length);
  if (!url.startsWith(base) || !assets.includes(name) || req.method !== 'GET') {
    return res.writeHead(404).end();
  }
  res.setHeader('Content-Security-Policy',
    "default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'");
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Content-Type',types[name.split('.').at(-1)]+'; charset=utf-8');
  res.end(bytes(name));
}

export function localServer() {
  return createServer((req,res)=>{
    const port = req.socket.localPort;
    if (!['127.0.0.1:'+port,'localhost:'+port].includes(req.headers.host)) return res.writeHead(403).end();
    serveLab(req,res);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const app = localServer();
  app.listen(Number(process.env.PORT ?? 8914),'127.0.0.1',()=>{
    console.log('WebMCP gift lab · http://127.0.0.1:'+app.address().port+'/#lab');
  });
}
