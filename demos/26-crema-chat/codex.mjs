// @ts-check
// One turn of Codex CLI on the ChatGPT sign-in of this computer: no tools, no API key, an answer in a given shape.
import {spawn} from 'node:child_process';
import {readFileSync,statSync} from 'node:fs';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,win32} from 'node:path';

/** @typedef {'notFound'|'signIn'|'quota'|'timeout'|'update'|'badAnswer'|'failed'} Why */
export class CodexError extends Error{
  /** @param {Why} why */
  constructor(why){super('Codex: '+why);this.why=why}
}

// What Codex needs to find its sign-in and the network. API keys and other secrets of this terminal stay out.
const passed=['PATH','HOME','USERPROFILE','APPDATA','LOCALAPPDATA','SYSTEMROOT','SYSTEMDRIVE','WINDIR','COMSPEC',
  'TEMP','TMP','TMPDIR','LANG','LC_ALL','CODEX_HOME','PROGRAMDATA','PROGRAMFILES','PATHEXT',
  'HTTPS_PROXY','HTTP_PROXY','NO_PROXY','SSL_CERT_FILE','CODEX_CA_CERTIFICATE'];

/** @param {string} file @returns {string|undefined} the text of a file, empty for a program */
const textOf=file=>{
  try{return !statSync(file).isFile()?undefined:file.toLowerCase().endsWith('.exe')?'':readFileSync(file,'utf8')}
  catch{return undefined}
};

/**
 * The program to start. On Windows npm puts a `codex.cmd` on the PATH, and Node starts a .cmd only through a
 * shell, which would read a prompt as commands. So the program behind it is read out of that file and started itself.
 * @param {string} [platform] @param {string} [path] @param {(file:string)=>string|undefined} [read] @returns {string[]}
 */
export function findCodex(platform=process.platform,path=process.env.PATH??'',read=textOf){
  if(platform!=='win32')return ['codex'];
  for(const dir of path.split(';').map(d=>d.replace(/^"(.*)"$/,'$1')).filter(d=>win32.isAbsolute(d))){
    const exe=win32.join(dir,'codex.exe');
    if(read(exe)!==undefined)return [exe];
    const target=/"%(?:dp0%|~dp0)\\?([^"%]+\.(exe|[cm]?js))"[ \t]+%\*/i.exec(read(win32.join(dir,'codex.cmd'))??'');
    if(target)return [...(/exe/i.test(target[2])?[]:[process.execPath]),win32.join(dir,target[1])];
  }
  throw new CodexError('notFound');
}

/** @param {string[]} args @param {string} cwd @param {string} input @param {number} limit @param {AbortSignal} [signal]
 * @returns {Promise<{out:string,err:string}>} */
function invoke(args,cwd,input,limit,signal){
  return new Promise((resolve,reject)=>{
    const [program,...first]=findCodex();
    const env=Object.fromEntries(passed.flatMap(k=>process.env[k]?[[k,process.env[k]]]:[]));
    const child=spawn(program,[...first,...args],{cwd,env,windowsHide:true,shell:false});
    // Settle at once. A child of the program may keep the pipes open for longer.
    const fail=(/** @type {Why} */ why)=>{done();child.kill();reject(new CodexError(why))};
    const abort=()=>fail('failed');
    const timer=setTimeout(()=>fail('timeout'),limit);
    const done=()=>{clearTimeout(timer);signal?.removeEventListener('abort',abort)};
    signal?.addEventListener('abort',abort);
    if(signal?.aborted)abort();
    let out='',err='';
    child.stdout.setEncoding('utf8').on('data',chunk=>{out+=chunk;if(out.length>1500000)fail('badAnswer')});
    child.stderr.setEncoding('utf8').on('data',chunk=>{err=(err+chunk).slice(-6000)});
    child.stdin.on('error',()=>{});
    child.on('error',e=>fail(/** @type {any} */(e).code==='ENOENT'?'notFound':'failed'));
    child.on('close',code=>{
      done();
      if(code===0)return resolve({out,err});
      const text=out+' '+err;
      reject(new CodexError(/usage limit|quota|rate limit/i.test(text)?'quota':
        /not logged in|unauthorized|authentication|401/i.test(text)?'signIn':
        /unexpected argument|unknown feature|unrecognized/i.test(text)?'update':'failed'));
    });
    child.stdin.end(input);
  });
}

let signedInUntil=0;
/** Only a ChatGPT sign-in, never an API key. A yes is kept for five minutes, to spare a start of the CLI per move.
 * @param {{fresh?:boolean,signal?:AbortSignal}} [options] */
export async function requireSignIn({fresh=false,signal}={}){
  if(!fresh&&Date.now()<signedInUntil)return;
  signedInUntil=0;
  const {out,err}=await invoke(['login','status'],tmpdir(),'',15000,signal);
  if(!/logged in using ChatGPT/i.test(out+err))throw new CodexError('signIn');
  signedInUntil=Date.now()+300000;
}

/** @param {object} schema @param {string} input @param {string} instructions @param {AbortSignal} [signal]
 * @returns {Promise<any>} */
export async function ask(schema,input,instructions,signal){
  await requireSignIn({signal});
  const dir=await mkdtemp(join(tmpdir(),'crema-chat-'));
  try{
    const file=join(dir,'answer.json');
    await writeFile(file,JSON.stringify(schema));
    const {out}=await invoke(['exec','--ignore-user-config','--ephemeral','--skip-git-repo-check','--sandbox','read-only',
      '-c','web_search="disabled"','-c','model_reasoning_effort="low"',
      '-c','developer_instructions='+JSON.stringify(instructions),
      ...['shell_tool','apps','plugins','memories','hooks','multi_agent','in_app_browser'].flatMap(f=>['--disable',f]),
      '--output-schema',file,'--json','-'],dir,input,90000,signal);
    try{
      const events=out.trim().split(/\r?\n/).map(line=>JSON.parse(line));
      if(events.at(-1)?.type!=='turn.completed')throw Error();
      return JSON.parse(events.filter(e=>e.type==='item.completed'&&e.item.type==='agent_message').at(-1).item.text);
    }catch{throw new CodexError('badAnswer')}
  }finally{
    // Windows can hold the folder a little longer. That must not cost a good answer.
    await rm(dir,{recursive:true,force:true,maxRetries:3}).catch(()=>{});
  }
}
