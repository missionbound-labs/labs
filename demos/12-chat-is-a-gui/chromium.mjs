// @ts-check
// Chrome DevTools Protocol over an inherited pipe, with no network debugging port.
// Protocol reference (web search): https://chromedevtools.github.io/devtools-protocol/tot/WebMCP/
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EventEmitter } from 'node:events';

function executable(){
  const candidates=[process.env.LAB_CHROME,
    ...[process.env.PROGRAMFILES,process.env['PROGRAMFILES(X86)'],process.env.LOCALAPPDATA]
      .filter(Boolean).flatMap(root=>[join(root,'Google/Chrome/Application/chrome.exe'),join(root,'Microsoft/Edge/Application/msedge.exe')]),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium','/usr/bin/chromium-browser'];
  const file=candidates.find(p=>p && existsSync(p));
  if(!file)throw Error('WebMCP needs Chrome. Install Chrome or set LAB_CHROME on the server.');
  return file;
}

/** @param {boolean} visible @param {boolean} [disableWebMCP] */
export async function launch(visible,disableWebMCP=false){
  const file=executable();
  const profile=await mkdtemp(join(tmpdir(),'lab12-chrome-'));
  const feature=disableWebMCP?'--disable':'--enable';
  const args=['--user-data-dir='+profile,'--remote-debugging-pipe',feature+'-features=WebMCP',
    feature+'-blink-features=WebMCP','--no-first-run','--no-default-browser-check','--disable-extensions',
    '--disable-background-networking','--disable-sync','--disable-component-update','--disable-default-apps',
    '--no-service-autorun','--window-size=820,780',...(visible?[]:['--headless']),'about:blank'];
  const child=spawn(file,args,{windowsHide:!visible,stdio:['ignore','ignore','ignore','pipe','pipe']});
  const writer=/** @type {import('node:stream').Writable} */(child.stdio[3]);
  const reader=/** @type {import('node:stream').Readable} */(child.stdio[4]);
  const bus=new EventEmitter();
  const pending=new Map();
  let seq=0,sessionId='',buffer='',closed=false;
  const ended=Error('WebMCP browser closed. Reopen it from the mode selector or restart the run.');
  function stop(){
    if(closed)return;
    closed=true;
    for(const {reject} of pending.values())reject(ended);
    pending.clear();
    bus.emit('stopped');
  }
  writer.on('error',stop);
  reader.on('error',stop);
  child.once('error',stop);
  child.once('exit',stop);
  const gone=new Promise(resolve=>child.once('close',()=>{
    stop();
    rm(profile,{recursive:true,force:true,maxRetries:6,retryDelay:250}).catch(()=>{}).finally(()=>resolve(true));
  }));
  reader.setEncoding('utf8').on('data',chunk=>{
    const parts=(buffer+chunk).split('\0');
    buffer=parts.pop() || '';
    for(const part of parts){
      if(!part)continue;
      const m=JSON.parse(part);
      const waiter=pending.get(m.id);
      if(waiter){
        pending.delete(m.id);
        if(m.error)waiter.reject(Object.assign(Error('WebMCP '+waiter.method+' failed: '+m.error.message),{code:m.error.code}));
        else waiter.resolve(m.result);
      }else if(m.method && m.sessionId===sessionId)bus.emit(m.method,m.params);
    }
  });

  /** @param {string} method @param {object} [params] @param {boolean} [root] @returns {Promise<any>} */
  function call(method,params={},root=false){
    if(closed)return Promise.reject(ended);
    const id=++seq;
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{pending.delete(id);reject(Error('WebMCP timeout during '+method));},10000);
      pending.set(id,{method,resolve:value=>{clearTimeout(timer);resolve(value);},reject:err=>{clearTimeout(timer);reject(err);}});
      writer.write(JSON.stringify({id,method,params,...(sessionId && !root?{sessionId}:{})})+'\0');
    });
  }
  /** @param {string} event @param {(data:any)=>boolean} [match] @returns {Promise<any>} */
  function until(event,match=()=>true){
    return new Promise((resolve,reject)=>{
      if(closed)return reject(ended);
      const done=()=>{clearTimeout(timer);bus.off(event,receive);bus.off('stopped',abort);};
      const abort=()=>{done();reject(ended);};
      const receive=data=>{if(match(data)){done();resolve(data);}};
      const timer=setTimeout(()=>{done();reject(Error('WebMCP did not receive '+event+'. Check your Chrome version.'));},9000);
      bus.on(event,receive);
      bus.once('stopped',abort);
    });
  }
  async function close(){
    if(!closed)void call('Browser.close',{},true).catch(()=>{});
    const kill=setTimeout(()=>{if(child.exitCode===null && !child.killed)child.kill();},2500);
    await gone;
    clearTimeout(kill);
  }
  try{
    const {product}=await call('Browser.getVersion');
    const {targetInfos}=await call('Target.getTargets');
    const page=targetInfos.find(t=>t.type==='page' && t.url==='about:blank');
    if(!page)throw Error('WebMCP could not find the isolated Chrome tab.');
    ({sessionId}=await call('Target.attachToTarget',{targetId:page.targetId,flatten:true}));
    await call('Page.enable');
    if(!disableWebMCP){
      try{await call('WebMCP.enable');}
      catch(err){
        if(err?.code!==-32601)throw err;
        // Some builds have a partial page API but no WebMCP protocol domain.
        // Restart only during setup, before any lab page or proposal exists.
        await close();
        return launch(visible,true);
      }
    }
    await call('Runtime.enable');
    await call('Runtime.addBinding',{name:'labDocumentReady'});
    if(!visible)await call('Emulation.setDeviceMetricsOverride',{width:820,height:680,deviceScaleFactor:1,mobile:false});
    return {call,until,close,bus,product,gone,disableWebMCP};
  }catch(err){await close();throw err;}
}
