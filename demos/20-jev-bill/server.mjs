// @ts-check
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname} from 'node:path';
/** @type {Record<string,string>} */
const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript',
  '.json':'application/json','.svg':'image/svg+xml','.woff2':'font/woff2','.md':'text/plain','.txt':'text/plain'};
const built=process.argv.includes('--gallery');
const base=new URL(built?'../../dist/':'./',import.meta.url);
createServer(async (req,res)=>{
  const path=(req.url??'/').split('?')[0];
  const file=path.slice(1)+(path.endsWith('/')?'index.html':'');
  const type=mime[extname(file)];
  if(!type||!/^[-a-zA-Z0-9_./]+$/.test(file)||file.includes('..')||
    (!built&&!['index.html','style.css','lab.mjs','engine.mjs','replay.json','DATA_LICENSE.md','TYPESAFE-LICENSE.txt'].includes(file))){
    res.writeHead(404).end();return;
  }
  try{
    const data=await readFile(new URL(file,base));
    res.writeHead(200,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store'}).end(data);
  }catch{res.writeHead(404).end()}
}).listen(18920,'127.0.0.1',()=>console.log('http://127.0.0.1:18920/'+(built?'jev/?lang=ru':'')));
