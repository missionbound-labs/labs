// @ts-check
// The page and, for this computer only, a way from the page to Codex CLI.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {ask,requireSignIn,CodexError} from './codex.mjs';
import {readRequest,wishSchema,wishPrompt,wishInput,checkWish,moveRequest,moveSchema,movePrompt,checkMove} from './chat.mjs';
const host='127.0.0.1';
const three='../../node_modules/three/';
const files=new Map(Object.entries({
  '/':'index.html',
  ...Object.fromEntries(['app.mjs','chat.mjs','driver.mjs','i18n.mjs','machine.mjs','neural.mjs','scene.mjs','sound.mjs',
    'setup.mjs','volume.mjs','webmcp.mjs','volume.json','weights.json','style.css','chat.css','crema.glb'].map(name=>['/'+name,name])),
  '/three.module.min.js':three+'build/three.module.min.js','/three.core.min.js':three+'build/three.core.min.js',
  ...Object.fromEntries(['loaders/GLTFLoader','utils/BufferGeometryUtils','environments/RoomEnvironment','controls/OrbitControls'].map(p=>['/'+p+'.js',three+'examples/jsm/'+p+'.js']))
}));
const types={html:'text/html; charset=utf-8',css:'text/css; charset=utf-8',json:'application/json',glb:'model/gltf-binary'};

/** @param {import('node:http').IncomingMessage} req */
async function bodyOf(req){
  let data='';
  req.setEncoding('utf8');
  for await(const chunk of req){data+=chunk;if(data.length>8192)return null}
  try{return JSON.parse(data)}catch{return null}
}

/** `model` and `signedIn` are replaced in tests. The model gets a schema, an input and instructions.
 * @param {{model?:typeof ask,signedIn?:()=>Promise<unknown>}} [options] */
export function createLab({model=ask,signedIn=()=>requireSignIn({fresh:true})}={}){
  let busy=false;
  return createServer(async(req,res)=>{
    const port=req.socket.localPort;
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('X-Frame-Options','DENY');
    // Only this computer, under its own name. A page of another site cannot call in.
    if(req.headers.host!==host+':'+port&&req.headers.host!=='localhost:'+port){res.writeHead(403).end();return}
    const path=(req.url||'').split('?')[0];
    if(req.method==='GET'){
      const file=files.get(path);
      if(!file){res.writeHead(404).end();return}
      try{
        const data=await readFile(new URL(file,import.meta.url));
        res.setHeader('Content-Type',types[file.split('.').at(-1)??'']??'text/javascript; charset=utf-8');
        res.end(data);
      }catch{res.writeHead(404).end()}
      return;
    }
    if(!['/capabilities','/order','/move'].includes(path)){res.writeHead(404).end();return}
    if(req.method!=='POST'||req.headers.origin!=='http://'+req.headers.host||req.headers['content-type']!=='application/json'){
      res.writeHead(403).end();return;
    }
    res.setHeader('Content-Type','application/json');
    const send=(status,value)=>{if(!res.destroyed)res.writeHead(status).end(JSON.stringify(value))};
    const problem=e=>e instanceof CodexError?e.why:'failed';
    const body=await bodyOf(req);
    if(path==='/capabilities'){
      // The CLI says whether it is signed in. No model turn is used.
      send(200,await signedIn().then(()=>({codex:true}),e=>({codex:false,why:problem(e)})));return;
    }
    const order=path==='/order'?readRequest(body):null,move=path==='/move'?moveRequest(body):null;
    if(!order&&!move){send(400,{error:'badRequest'});return}
    if(busy){send(409,{error:'busy'});return}
    busy=true;
    // Taking control in the page closes the request, and that stops the turn.
    const stop=new AbortController();
    res.on('close',()=>{if(!res.writableEnded)stop.abort()});
    try{
      const reply=order?checkWish(await model(wishSchema,wishInput(order),wishPrompt,stop.signal)):
        move?checkMove(await model(moveSchema,JSON.stringify({goal:move.goal,screen:move.screen,refused:move.refused}),
          movePrompt(move.lang),stop.signal),move.screen.actions):null;
      if(!reply)throw new CodexError('badAnswer');
      send(200,reply);
    }catch(e){send(502,{error:problem(e)})}
    finally{busy=false}
  });
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const port=Number(process.env.PORT||8026);
  createLab().on('error',e=>{
    console.error(/** @type {any} */(e).code==='EADDRINUSE'?'Port '+port+' is taken. Stop the other server, or set PORT to another number.':e.message);
    process.exitCode=1;
  }).listen(port,host,()=>{
    console.log('Crema with a chat: http://'+host+':'+port);
    console.log('Free-text orders use Codex CLI and your ChatGPT sign-in. Stop with Ctrl+C.');
  });
}
