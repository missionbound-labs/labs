// @ts-check
import { randomUUID } from 'node:crypto';
import { seed, APP, TODAY } from './app.mjs';
import { codex, responseSchema } from './codex.mjs';
import { hypermedia, proposalSchema, simulate } from './hypermedia.mjs';
import { wallet, walletPolicy } from './wallet.mjs';
import { dispatcher } from './dispatcher.mjs';

/** @typedef {import('./app.mjs').Call} Call */
/** @typedef {{id:string,booking:string,reason:string,amount:number,currency:string}} Quote */
/** @param {unknown} x */
const object = x=>!!x && typeof x==='object' && !Array.isArray(x);
/** @param {any} output @returns {Call|null} */
function parse(output) {
  if (!object(output) || typeof output.reply!=='string' || typeof output.continue!=='boolean' ||
      output.reply.length>4000) throw Error('Invalid model response. No action taken.');
  const a=output.action;
  if (a===null) return null;
  if (!object(a) || typeof a.name!=='string' || !object(a.args) ||
      Object.keys(a).some(k=>!['name','args'].includes(k))) throw Error('Malformed proposal. No action taken.');
  const args={...a.args};
  return {name:a.name,args};
}

/** Each tab gets an independent fictional airline and a customer-only approval channel.
 * @param {typeof codex} [propose]
 * @param {{app:typeof APP,prompt?:string,notes?:Record<string,string>,projection?:string}} [design]
 * @param {ReturnType<typeof dispatcher>} [gate] */
export function desk(propose=codex,design={app:APP},gate=dispatcher()) {
  const {view,dispatch,newSession,SCENES}=design.app;
  const {projection='scene'}=design;
  const store=seed(), session=newSession(), id=randomUUID(), customerKey=randomUUID();
  /** @type {Quote|null} */
  let quote=null;
  /** @type {Quote|null} */
  let approved=null;
  /** @type {any[]} */
  const history=[];
  let revision=0, busy=false, remaining=0, instruction='';
  function consent() {
    return !!(quote && approved && approved.id===quote.id && approved.booking===session.ctx.bookingId &&
      approved.amount===session.ctx.pending?.amount && approved.reason===session.ctx.pending.reason &&
      approved.currency===quote.currency);
  }
  function screen() {
    const v=view(store,session);
    // Remove hidden controls from the names, descriptors AND buttons sent to the model.
    const names=v.actions.filter(name=>{
      const effect=v.effects[name];
      if (effect==='pay') return consent();
      if (effect==='choose_refund' || effect==='open_booking') return v.choices.some(c=>c.call.name===name);
      return true;
    });
    const extra=design.notes ? {notes:design.notes[v.scene],buttons:names.map(name=>{
      const a=SCENES[v.scene].actions[name];
      return {name,label:a.label,target:SCENES[a.to].title};
    })} : {};
    return {...v,...extra,actions:names,effects:Object.fromEntries(names.map(n=>[n,v.effects[n]])),
      choices:v.choices.filter(c=>names.includes(c.call.name)),
      data:{...v.data,today:TODAY,approved:consent()}};
  }
  /** @param {ReturnType<typeof screen>} v */
  function project(v) {
    if(projection!=='actions')return v;
    return {data:v.data,actions:v.actions};
  }
  let lastDocument;
  const experiment=wallet(propose,design.prompt,gate);
  function snapshot(hyper=false,exchange=undefined) {
    const current=screen();
    const mcp=hyper?server.inspect(exchange):undefined;
    lastDocument=mcp;
    if(mcp)return {id,revision,screen:current,quote,approved:consent(),mcp,projection:'hypermedia',
      schema:proposalSchema,modelScreen:mcp.document.page,wallet:experiment.status(mcp.document.page),
      refunds:structuredClone(store.refunds),tickets:structuredClone(store.tickets),more:remaining>0};
    return {id,revision,screen:current,quote,approved:consent(),schema:responseSchema(current,SCENES,projection),
      ...(design.notes?{projection,modelScreen:project(current)}:{}),
      refunds:structuredClone(store.refunds),tickets:structuredClone(store.tickets),more:remaining>0};
  }
  /** @param {Call} action */
  function apply(action) {
    if (!screen().actions.includes(action.name)) {
      const actions=SCENES[session.scene].actions;
      if(quote && Object.hasOwn(actions,action.name) && actions[action.name].effect==='pay' && !consent()){
        return {ok:false,code:'not_offered',reason:'The customer has not approved this exact quote. No payment was made.'};
      }
      return {ok:false,code:'not_offered',reason:'This action is unavailable on the current screen.'};
    }
    const effect=SCENES[session.scene].actions[action.name].effect;
    if (effect==='choose_refund' && action.args?.amount===null) delete action.args.amount;
    if (effect==='pay' && !consent()) return {ok:false,code:'approval_required',reason:'Customer approval is required.'};
    const result=dispatch(store,session,action);
    if (result.ok) {
      // A successful move consumes any approval, even when navigating back to the same fare.
      approved=null;
      const p=session.ctx.pending;
      quote=p && session.ctx.bookingId ? {id:randomUUID(),booking:session.ctx.bookingId,reason:p.reason,
        amount:p.amount,currency:'USD'} : null;
    }
    return result;
  }
  const server=hypermedia(()=>{
    const v=screen();
    const actions=v.actions.map(name=>{
      const {label,description,params,to}=SCENES[v.scene].actions[name];
      return {id:name,label,description,fields:params,destination:SCENES[to].title};
    });
    return {id:v.scene,title:v.title,notes:design.notes?.[v.scene] || '',data:v.data,actions};
  },apply);
  /** @param {Record<string,any>} request */
  function check(request) {
    if (busy || request.id!==id || request.revision!==revision) throw RangeError('Stale request');
  }
  return {
    start:()=>({...snapshot(),customerKey}),
    // The full application is for the human inspector only.
    world:()=>({application:design.app.config,notes:design.notes || {},instructions:design.prompt || '',walletTest:walletPolicy,
      approval:'Every pay action requires separate customer approval for this exact quote.'}),
    snapshot,
    compareWallet:request=>experiment.compare(request,lastDocument),
    rpc:server.rpc,
    /** @param {Record<string,any>} request */
    approve(request) {
      check(request);
      const q=request.quote;
      if (!quote || !q || approved || customerKey!==request.customerKey ||
          q.id!==quote.id || q.booking!==quote.booking || q.reason!==quote.reason ||
          q.currency!==quote.currency || q.amount!==quote.amount) throw RangeError('Invalid confirmation');
      approved={...quote};
      revision++;
      return snapshot();
    },
    /** @param {Record<string,any>} request @param {Awaited<ReturnType<typeof import('./webmcp.mjs').browserDesk>>} [browser]
     * @param {'simulator'|'codex'} [driver] */
    async turn(request,browser,driver) {
      check(request);
      if (Object.keys(request).some(k=>!['id','revision','text','admissionThreshold'].includes(k))) throw RangeError();
      const follow=request.text===undefined;
      const gated=Object.hasOwn(request,'admissionThreshold');
      if(gated && (follow || driver!=='codex'))throw RangeError();
      if (follow && !remaining) throw RangeError();
      if(driver==='simulator' && follow)throw RangeError();
      if (!follow && (typeof request.text!=='string' || !request.text.trim() || request.text.length>2000)) throw RangeError();
      const text=follow?instruction:request.text.trim();
      const before=screen();
      busy=true;
      try {
        const mcp=driver?(lastDocument ?? server.inspect()):undefined;
        // Dispatch once per customer message. Follow-up steps belong to the admitted turn.
        const admission=gated?await gate.decide(text,request.admissionThreshold):undefined;
        if(admission && admission.action!=='allow'){
          remaining=0;
          instruction='';
          revision++;
          return {...snapshot(true,mcp.exchange),step:{text,driver,admission,from:before.scene,
            to:before.scene,reply:'',result:null,action:null,proposal:null,offered:[]}};
        }
        const input=mcp?{modelScreen:mcp.document.page,schema:proposalSchema}:
          browser?await browser.read(snapshot()):{modelScreen:project(before),schema:responseSchema(before,SCENES,projection)};
        const output=driver==='simulator'?simulate(text):await propose({screen:input.modelScreen,history:history.slice(-8),
          ...(mcp?{tools:mcp.tools}:{}),
          schema:input.schema,prompt:design.prompt,
          text:follow?'Continue the same request if still needed. Original message: '+text:text});
        let action=parse(output);
        let exchange;
        if(driver && action){
          exchange=server.submit(action);
          const args=exchange.request.params.arguments;
          action=action.name==='execute'?{name:args.action,args:args.fields}:null;
        }
        if(browser && action)action=await browser.select(action);
        if(!driver && projection==='press' && action){
          const {button,...args}=action.args ?? {};
          if(action.name!=='press' || typeof button!=='string')throw Error('Malformed proposal. Expected a button.');
          action={name:button,args};
        }
        const result=driver?exchange?.response.result.structuredContent.outcome ?? null:action?apply(action):null;
        revision++;
        const left=follow?remaining-1:3;
        // Stop at every decision, refusal, payment, ticket or quote. No automatic payment.
        remaining=result?.ok && !quote && !('event' in result && result.event) && output.continue ? left : 0;
        instruction=text;
        const step={text:follow?null:text,reply:output.reply,action,result,proposal:output.action,
          ...(admission?{admission}:{}),
          ...(driver?{driver,exchange}:{}),
          from:before.scene,to:session.scene,offered:before.actions};
        history.push({customer:step.text,reply:step.reply,move:action?.name,ok:result?.ok,
          ...(projection==='actions'?{}:{from:step.from,to:step.to}),feedback:result && !result.ok?result.reason:undefined});
        if (history.length>8) history.shift();
        return {...snapshot(!!driver,exchange ?? mcp?.exchange),step};
      } finally { busy=false; }
    }
  };
}
