// @ts-check
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { readFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { once } from 'node:events';
import { launch } from './chromium.mjs';

const script=readFileSync(new URL('page.mjs',import.meta.url));
const style=readFileSync(new URL('page.css',import.meta.url));
const polyfill=readFileSync(new URL('vendor/polyfill.js',import.meta.url));

/** @param {any} state */
function definitions(state){
  const variants=state.schema.properties.action.anyOf.filter(v=>v.type==='object');
  return variants.map(({properties:p})=>({
    name:p.name.enum[0],description:p.name.description || 'Select one button on this screen',
    inputSchema:p.args,single:state.projection==='press'
  }));
}

/** Serve only the current document on a private loopback origin. It cannot call the builder.
 * @param {'visible'|'headless'} mode @param {boolean} [forcePolyfill] */
export async function browserDesk(mode,forcePolyfill=process.env.LAB_WEBMCP_POLYFILL==='1'){
  const chrome=await launch(mode==='visible',forcePolyfill);
  const {call,bus,until}=chrome;
  let path='',html='',origin='',frameId='',token='',ready=false;
  let pageContext=0,provider='';
  const registered=new Map();
  const http=createServer((req,res)=>{
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Content-Type-Options','nosniff');
    if(req.method==='GET' && 'http://'+req.headers.host===origin){
      if(req.url===path)return res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(html);
      if(req.url==='/page.mjs')return res.writeHead(200,{'Content-Type':'text/javascript'}).end(script);
      if(req.url==='/vendor/polyfill.js')return res.writeHead(200,{'Content-Type':'text/javascript'}).end(polyfill);
      if(req.url==='/page.css')return res.writeHead(200,{'Content-Type':'text/css'}).end(style);
    }
    res.writeHead(404).end();
  });
  try{
    http.listen(0,'127.0.0.1');
    await once(http,'listening');
    origin='http://127.0.0.1:'+/** @type {import('node:net').AddressInfo} */(http.address()).port;
  }catch(e){await chrome.close();throw e;}
  const shutdown=()=>{http.close();http.closeAllConnections();};
  chrome.gone.then(shutdown);
  bus.on('Page.frameNavigated',({frame})=>{
    if(frame.parentId)return;
    ready=false;
    pageContext=0;
    registered.clear();
    frameId=frame.url===origin+path?frame.id:'';
  });
  bus.on('Runtime.bindingCalled',({name,payload,executionContextId})=>{
    if(name!=='labDocumentReady' || !frameId || ready)return;
    let message;
    try{message=JSON.parse(payload);}catch{return;}
    if(message?.token===token)bus.emit('labReady',{...message,executionContextId});
  });
  bus.on('WebMCP.toolsAdded',({tools})=>{
    for(const t of tools)if(t.frameId===frameId)registered.set(t.name,t);
  });
  bus.on('WebMCP.toolsRemoved',({tools})=>{
    for(const t of tools)if(t.frameId===frameId && registered.get(t.name)?.toolId===t.toolId)registered.delete(t.name);
  });
  /** @param {string} name @param {object} input */
  async function invoke(name,input){
    const tool=registered.get(name);
    if(!tool || !frameId)throw Error('WebMCP page changed. Reopen the browser from the mode selector.');
    let out;
    if(pageContext){
      // Fixed entry point in the current document. Arguments are data, never source code.
      const {result,exceptionDetails}=await call('Runtime.callFunctionOn',{
        executionContextId:pageContext,returnByValue:true,awaitPromise:true,
        functionDeclaration:'function(name,input){return window.labInvoke(name,input)}',
        arguments:[{value:name},{value:input}]
      });
      if(exceptionDetails)throw Error('WebMCP polyfill could not run '+name);
      out=result.value;
    }else out=await nativeCall(tool,input);
    if(typeof out==='string')out=JSON.parse(out);
    if(out?.token!==token)throw Error('WebMCP returned a stale document.');
    return out;
  }
  /** @param {any} tool @param {object} input */
  async function nativeCall(tool,input){
    // Chrome can deliver the reply and the event in one pipe chunk.
    const early=new Map();
    const remember=r=>early.set(r.invocationId,r);
    bus.on('WebMCP.toolResponded',remember);
    let response;
    try{
      const {invocationId}=await call('WebMCP.invokeTool',{frameId,...(tool.toolId?{toolId:tool.toolId}:{toolName:tool.name}),input});
      response=early.get(invocationId) ?? await until('WebMCP.toolResponded',r=>r.invocationId===invocationId);
    }finally{bus.off('WebMCP.toolResponded',remember);}
    if(response.status!=='Completed')throw Error('WebMCP tool did not complete: '+response.status);
    return response.output;
  }

  /** @param {any} state */
  async function read(state){
    if(!ready)throw Error('WebMCP page unavailable. Switch mode or restart this run.');
    const expected=definitions(state);
    const {modelScreen}=await invoke('_inspect',{});
    if(!isDeepStrictEqual(modelScreen,JSON.parse(JSON.stringify(state.modelScreen))))throw Error('WebMCP screen out of sync.');
    const schema=structuredClone(state.schema);
    const variants=schema.properties.action.anyOf;
    for(const [i,def] of expected.entries()){
      const actual=registered.get(def.name);
      if(!actual || !isDeepStrictEqual(actual.inputSchema,def.inputSchema))throw Error('WebMCP tool mismatch for '+def.name);
      variants[i].properties.args=actual.inputSchema;
    }
    return {modelScreen,schema};
  }

  /** @param {any} state @param {string} [last] */
  async function navigate(state,last=''){
    ready=false;
    token=randomUUID();
    const {screen,modelScreen,revision:step}=state;
    path='/screen/'+screen.scene+'?step='+step;
    const data=JSON.stringify({screen,modelScreen,step,tools:definitions(state),token,last}).replaceAll('<','\\u003c');
    html=`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
      <title>Lab 12</title><link rel="stylesheet" href="/page.css"><main></main>
      <script type="application/json" id="data">${data}</script><script type="module" src="/page.mjs"></script></html>`;
    const [doc]=await Promise.all([
      until('labReady'),
      call('Page.navigate',{url:origin+path})
    ]);
    if(doc.error || (chrome.disableWebMCP && !doc.directory))throw Error('WebMCP registration failed. Try a recent Chrome build or Direct JSON.');
    provider=doc.provider;
    if(doc.directory){
      pageContext=doc.executionContextId;
      for(const tool of doc.directory)registered.set(tool.name,tool);
    }else if(!registered.has('_inspect')){
      await until('WebMCP.toolsAdded',()=>registered.has('_inspect'));
    }
    const tools=definitions(state).map(t=>t.name);
    if(registered.size!==tools.length+1 || !registered.has('_inspect'))throw Error('WebMCP tool list out of sync.');
    ready=true;
    await read(state);
    await delay(90);
    const {cssContentSize:size}=await call('Page.getLayoutMetrics');
    const clip={x:0,y:0,width:Math.min(1920,size.width),height:Math.min(3000,size.height),scale:1};
    const {data:jpeg}=await call('Page.captureScreenshot',{format:'jpeg',quality:78,captureBeyondViewport:true,clip});
    return {mode,product:chrome.product,provider,path,tools,jpeg};
  }
  /** @param {{name:string,args?:object}} action */
  async function select(action){
    if(!ready || action.name==='_inspect')throw Error('WebMCP cannot select that action.');
    const result=await invoke(action.name,action.args || {});
    if(result.name!==action.name || !isDeepStrictEqual(result.args,action.args))throw Error('WebMCP returned an unexpected action.');
    if(mode==='visible')await delay(480);
    return {name:result.name,args:result.args};
  }
  return {navigate,read,select,mode,close:chrome.close};
}
