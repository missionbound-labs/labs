// @ts-check
import { spawn } from 'node:child_process';
import { mkdtemp, writeFile, unlink, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
// Pass no API keys, provider overrides, inherited thread IDs or unrelated application secrets.
function environment() {
  const keys = ['PATH','HOME','USERPROFILE','APPDATA','LOCALAPPDATA','SYSTEMROOT','WINDIR',
    'TEMP','TMP','TMPDIR','LANG','LC_ALL','CODEX_HOME','PROGRAMDATA','PROGRAMFILES','PATHEXT'];
  return Object.fromEntries(keys.filter(k=>process.env[k]).map(k=>[k,process.env[k]]));
}

/** @param {string[]} args @param {string} cwd @param {string} input @param {number} timeout */
function invoke(args,cwd,input,timeout) {
  return new Promise((resolve,reject)=>{
    const child = spawn('codex',args,{cwd,env:environment(),windowsHide:true,shell:false,timeout});
    let out='',err='';
    child.stdout.setEncoding('utf8').on('data',chunk=>{
      out+=chunk;
      if (out.length>1500000) child.kill();
    });
    child.stderr.setEncoding('utf8').on('data',chunk=>{err=(err+chunk).slice(-6000);});
    child.stdin.on('error',()=>{});
    child.on('error',()=>reject(new Error('Codex CLI unavailable. Choose Continue with ChatGPT to run without it.')));
    child.on('close',(code,signal)=>{
      if (signal) return reject(new Error('Codex stopped or timed out. Please retry.'));
      if (code!==0) {
        const msg=out+' '+err;
        const problem = /usage limit|quota|rate limit/i.test(msg)?'Codex usage limit reached.':
          /not logged in|unauthorized|authentication|401/i.test(msg)?'Sign in with ChatGPT using codex login.':
          /schema.*invalid|invalid.*schema/i.test(msg)?'Codex rejected the current action schema.':
          /unexpected argument|unknown feature/i.test(msg)?'Update Codex CLI to use this lab.':
          'Codex could not complete this step. Check your connection and codex login status.';
        return reject(new Error(problem));
      }
      resolve({out,err});
    });
    child.stdin.end(input);
  });
}

/** @param {string} cwd */
export async function requireSubscription(cwd) {
  const {out,err}=await invoke(['login','status'],cwd,'',12000);
  if (!/logged in using ChatGPT/i.test(out+err)) {
    throw Error('Sign in with ChatGPT directly or via Codex CLI. API-key login is disabled.');
  }
}

/** Run one independent subscription turn with a schema supplied by the host.
 * @param {object} schema @param {string} input @param {string} [prompt] @param {string} [model] */
export async function structuredTurn(schema,input,prompt,model) {
  const dir=await mkdtemp(join(tmpdir(),'airline-desk-'));
  const path=join(dir,'response.json');
  try {
    await requireSubscription(dir);
    await writeFile(path,JSON.stringify(schema),{flag:'wx'});
    const args=['exec','--ignore-user-config','--ephemeral','--skip-git-repo-check','--sandbox','read-only',
      '-c','web_search="disabled"','-c','model_reasoning_effort="low"',
      ...(model?['--model',model]:[]),
      ...(prompt===undefined?[]:['-c','developer_instructions='+JSON.stringify(prompt)]),
      ...['shell_tool','apps','plugins','memories','hooks','multi_agent','in_app_browser'].flatMap(f=>['--disable',f]),
      '--output-schema',path,'--json','-'];
    const {out}=await invoke(args,dir,input,90000);
    try {
      const events=out.trim().split(/\r?\n/).map(line=>JSON.parse(line));
      const message=events.filter(e=>e.type==='item.completed' && e.item.type==='agent_message').at(-1);
      if (events.at(-1)?.type!=='turn.completed') throw Error();
      const response=JSON.parse(message.item.text);
      // Only the CLI completion event can supply usage. Never trust generated text for metering.
      const raw=events.at(-1).usage;
      const usage=Object.fromEntries(['input_tokens','cached_input_tokens','output_tokens']
        .filter(k=>Number.isSafeInteger(raw?.[k]) && raw[k]>=0).map(k=>[k,raw[k]]));
      return {response,usage};
    } catch { throw Error('Codex returned no valid proposal. The desk did not move.'); }
  } finally {
    await unlink(path).catch(()=>{});
    await rmdir(dir).catch(()=>{});
  }
}
