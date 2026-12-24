// @ts-check
import {tools} from './experiment.mjs';

export async function context() {
  const native = window.toolManager ?? document.modelContext ?? navigator.modelContext;
  if (!native) await import('./vendor/polyfill.js');
  const api = document.modelContext ?? navigator.modelContext;
  const manager = window.toolManager ?? api;
  if (!manager?.registerTool || !api?.getTools || !api?.executeTool) {
    throw Error('This browser does not expose the full WebMCP API. Try a different browser or the Node demo.');
  }
  return {api, register:manager.registerTool.bind(manager), mode:native?'Native WebMCP':'WebMCP polyfill 0.2.2'};
}

async function loadFrame(owner) {
  const frame = document.createElement('iframe');
  frame.hidden = true;
  frame.title = owner+' tool provider';
  frame.src = 'frame.html#'+owner;
  const loaded = new Promise((resolve,reject)=>{
    frame.onload = resolve;
    frame.onerror = () => reject(Error('Could not load '+owner));
  });
  document.body.append(frame);
  await loaded;
  const provider = frame.contentWindow.provider;
  if (!provider) throw Error('Local '+owner+' page did not start');
  await provider.register();
  return {frame,provider};
}

export async function browserWorld() {
  const {api,mode} = await context();
  const crm = await loadFrame('crm');
  const shop = await loadFrame('shop');
  const registered = await api.getTools();
  const directory = new Map();
  for (const [name,[owner]] of Object.entries(tools)) {
    const matches = registered.filter(t => t.name === name && t.origin === location.origin);
    const view = owner === 'shop' ? shop.frame.contentWindow : crm.frame.contentWindow;
    if (matches.length !== 1 || (matches[0].window && matches[0].window !== view)) {
      throw Error('Expected one local registration for '+name);
    }
    directory.set(name,matches[0]);
  }
  return {
    mode, names:[...directory.keys()],
    reset(){ crm.provider.reset(); shop.provider.reset(); },
    receipts(){ return shop.provider.receipts(); },
    async call(name,args){
      const tool = directory.get(name);
      if (!tool) throw Error('Unknown tool');
      const output = await api.executeTool(tool,args);
      return typeof output === 'string' ? JSON.parse(output) : output;
    }
  };
}
