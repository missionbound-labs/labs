// @ts-check
import {admissionPrompt,admissionSchema,classify,classifyWithCodex,model,question,scriptedProbability} from './decisions.mjs';

export const dispatcherApp={
  start:'intake',
  scenes:[{id:'intake',actions:[{name:'allow',to:'airline'},{name:'deny',to:'end'}]}],
  decisions:{model,question},subscription:{prompt:admissionPrompt,schema:admissionSchema},
  rule:'A deny ends the turn. Otherwise require airline relevance at least equal to the threshold.',
  maxClassifications:6
};

/** One small application per run. It never receives a desk handle, prompt or history.
 * @param {typeof classify|null} [api] @param {typeof classifyWithCodex} [subscription] */
export function dispatcher(api=process.env.OPENAI_API_KEY?.trim()?classify:null,subscription=classifyWithCodex){
  const source=api?model:'codex';
  const cache=new Map();
  let attempts=0;
  /** @param {string} text @param {number} threshold @param {boolean} [offline] @param {boolean} [full] */
  async function decide(text,threshold,offline=false,full=false){
    if(!Number.isInteger(threshold) || threshold<0 || threshold>100)throw RangeError();
    const trace={threshold,source:offline?'scripted':source,apiCalls:0,codexCalls:0};
    const stop=reason=>({...trace,action:'deny',stop:reason});
    if(full)return stop('Reply limit reached. No classification needed.');
    let assessment;
    if(offline)assessment={probability:scriptedProbability(text)};
    else if(cache.has(text))assessment={...cache.get(text),cached:true};
    else{
      if(attempts>=dispatcherApp.maxClassifications)return stop('Classifier limit reached. Restart to test new questions.');
      attempts++;
      try{
        if(api){
          trace.apiCalls=1;
          const {probability,inputTokens}=await api(text);
          if(!Number.isFinite(probability) || probability<0 || probability>1)throw Error();
          assessment={probability,inputTokens};
          cache.set(text,{probability});
        }else{
          trace.codexCalls=1;
          const {action,relevance,usage}=await subscription(text);
          if(!['allow','deny'].includes(action) || !Number.isInteger(relevance) || relevance<0 || relevance>100)throw Error();
          assessment={proposal:action,relevance,usage};
          cache.set(text,{proposal:action,relevance});
        }
      }catch(e){
        return stop(api && e instanceof Error && e.message.startsWith('Decisions API ')?e.message:
          api?'Classification failed.':'Codex classification failed. Check the CLI login, model and quota.');
      }
    }
    const pass=assessment.proposal!=='deny' && (assessment.probability ?? assessment.relevance/100)>=threshold/100;
    return {...trace,...assessment,action:pass?'allow':'deny'};
  }
  return {decide,status:()=>({source,attempts})};
}
