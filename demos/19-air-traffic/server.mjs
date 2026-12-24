// @ts-check
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
const host='127.0.0.1',port=Number(process.env.AIR_PORT||18919);
const files=['index.html','style.css','app.mjs','world.mjs','engine.mjs','radar.mjs','weights.json'];
files.push('capacity.html','capacity.css','capacity.mjs','race.mjs','benchmark.mjs','learn.mjs','coach.mjs','policy.json','scorecard.mjs','lang.mjs');
createServer(async(req,res)=>{
  const path=req.url?.split('?')[0].slice(1)||'index.html';
  if(![host+':'+port,'localhost:'+port].includes(req.headers.host||'')||req.method!=='GET'||!files.includes(path)){
    res.writeHead(404).end();return;
  }
  try{
    const contents=await readFile(new URL(path,import.meta.url));
    const type=path.endsWith('.html')?'text/html':path.endsWith('.css')?'text/css':path.endsWith('.json')?'application/json':'text/javascript';
    res.writeHead(200,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
    res.end(contents);
  }catch{res.writeHead(404).end()}
}).listen(port,host,()=>console.log('http://'+host+':'+port+'/'));
