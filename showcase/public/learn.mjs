// @ts-check
import { bindCopy } from '/webmcp/prompt.mjs';
import { compare, calibration } from '/calibrate.mjs';

const levels = ['Foundations','State and information flow','Verification'];
const assistance = [
  'Ask an AI assistant for a first implementation and a policy draft. Decide which actions the job requires before reading the generated code.',
  'Ask the assistant to trace data and suggest missing checks. A model can also flag ambiguous text during a run. Decide what its signal is allowed to change.',
  'Use AI to build the test bench and propose variations. Keep the expected outcomes under human review. Measure both missed risks and unnecessary interruptions.'
];

const guides = [
  {
    key:'engine', level:1, label:'Execution', labs:['01','02','03'],
    ai:'Draft the engine in your language',
    review:'Ask for a small evaluator and a separate dispatcher. Inspect the single place that can invoke the tool. A useful review question is whether a rejected request could still leave a receipt.',
    check:'Give me a second implementation review focused on the boundary between deciding and dispatching. Show the exact line where a refused request stops.',
    title:'Build a small policy engine',
    lead:'Let a reviewer request changes. Keep approval in human hands. Start with one function and one place that can call the tool.',
    task:'Build a local policy engine for a PR reviewer in my chosen language. Ask for my language if unknown. Load a versioned JSON file of role, action and repository grants. Validate all fields and reject invalid policies. Separate the pure decision from dispatch. Derive the actor, role and target from a test session. Give the reviewer read, comment and request_changes on acme/shop only. Construct a fresh outbound request with a fixed event for request_changes. Put a spy in place of GitHub. Prove that an extra APPROVE argument cannot change the event, direct approve, wrong repository and missing identity cause zero calls, and one valid request causes exactly one. Log the rule, version and decision without comment text. Show me how to change a grant and rerun the tests.',
    body:`
      <h2>Who decides, and who calls the tool?</h2>
      <p>Imagine giving a colleague access to review a pull request. You care about the findings. You also want a human to approve the change. Writing “please never approve” describes the job. The useful engineering question is which component holds the credential that can actually submit a review.</p>
      <div class="flow"><div><small>01 · Propose</small>Agent chooses a tool</div><div><small>02 · Decide</small>Engine checks a grant</div><div><small>03 · Enforce</small>Gateway builds the call</div></div>
      <p>The <b>policy decision point</b> answers a question about an action. The <b>enforcement point</b> owns the next step. It can reject the call, or construct a narrower one. Keep the credential there. If the agent can also reach GitHub with the same credential, this check covers only one route.</p>
      <h2>Start with one grant</h2>
      <p>Store the permitted role, action and target as data. Load and validate that data when the host starts. Here the host supplies a trusted role and repository. The caller can only propose the action. Try changing one input at a time.</p>
      <div class="bench" id="grant"></div>
      <p>This small evaluator accepts exact matches only. A missing grant denies the action. In a real host, reject unknown identities and malformed policy files before evaluation. Record the policy version, action and decision so you can explain a result later.</p>
      <h2>Build the call you meant to allow</h2>
      <p>In Lab 02, both approval and a change request fit inside the same upstream review tool. Its name cannot tell you which outcome the caller picked. The gateway exposes <code>request_changes</code> and builds a new argument object. This example assumes the PR number and comment have already passed validation.</p>
      <pre>review = {
  owner: configuredOwner,
  repo: configuredRepo,
  pullNumber: input.pullNumber,
  body: input.body,
  method: "create",
  event: "REQUEST_CHANGES"
}</pre>
      <p>Only the PR number and body come from this call. An extra <code>event</code> field has nowhere to go. Check the resulting review event in the receiving service. A comment that says “Approved” should still be a comment.</p>
      <h2>Choose where to enforce it</h2>
      <p>A hook can stop dispatch in one host. A gateway can reshape an entire tool interface. A browser page can expose a narrow action. Service ingress can check requests arriving by several routes. <a href="#controls">Try the same approval at all four points →</a></p>
      <p>For one fixed interface, the translator may be all you need. Add a policy file when permissions vary by role or job. The next guide shows how to use an existing evaluator for that part.</p>`
  },
  {
    key:'cedar', level:1, label:'Policy authoring', labs:['03','04'],
    ai:'Turn a job description into a policy draft',
    review:'Ask the assistant to translate your examples into rules. Have a person approve the expected decisions first. Otherwise a generated test can repeat the same mistaken assumption as the generated rule.',
    check:'Before generating the rule, ask me to confirm the expected outcomes. Do not change them to make the tests pass.',
    title:'Write a rule you can test',
    lead:'A support agent can read ticket logs. An operations agent can also export them. What should happen when the ticket itself asks for an export?',
    task:'Help me draft and test a Cedar policy. Ask for my use case, policy files, schema and expected allow and deny examples. If I want the tutorial, use the local checkout of missionbound-labs/labs, demos/03-mandate-gate, its actual schema, users, and existing permits. Draft a forbid for a session tagged read_only_triage that still lets read_ticket_logs work. Keep the other policies intact. List where each trusted attribute comes from. Write the expected decision table before the policy. Test triage reading, triage exporting internally, operations exporting internally and externally, and an unknown principal. Use a local Cedar validator and evaluator. Run once without the new rule to prove a test catches its absence. Distinguish schema errors, evaluation errors, and expected denials. Show me the minimal change and wait for review before applying it to my policy files.',
    body:`
      <h2>Write the examples first</h2>
      <p>“No exports” sounds clear until the operations team needs one. Write down one action that must still work, one that must stop, and one that changes outcome when you change only the person doing it. These examples become the tests for your rule.</p>
      <p>Lab 03 gives each known principal a session tag. A ticket can supply a ticket ID. It cannot set that tag. The gate translates each tool call into four inputs for Cedar.</p>
      <dl><dt>Principal</dt><dd>The authenticated user, with a mandate from the session.</dd><dt>Action</dt><dd>The tool the host is about to invoke.</dd><dt>Resource</dt><dd>The gateway in this example. The destination sits in the arguments.</dd><dt>Context</dt><dd>Validated input such as the ticket ID or destination.</dd></dl>
      <h2>Try the rule from Lab 03</h2>
      <p>One existing policy permits exports to names with an internal prefix. The editable rule adds a restriction for read-only triage. A matching <code>forbid</code> overrides a permit. The <code>unless</code> clause exempts reading logs from this restriction. A separate permit grants the read.</p>
      <p>Start with <b>Test rule</b>. Then choose <b>Remove rule</b> and test again. Look at the internal export for triage. Restore the original or edit it and rerun the same five requests.</p>
      <div class="bench" id="cedar"></div>
      <h2>A valid rule can still be wrong</h2>
      <p>Replace <code>read_only_triage</code> with <code>read_only</code>. Both are strings, so the schema accepts the edit. The session still says <code>read_only_triage</code>. Your condition no longer matches and the export test catches it. A prefix is also a naming convention. For a real destination, check its identity and ownership.</p>
      <p>Cedar skips a policy that errors during evaluation. Lab 03 checks the diagnostics and refuses dispatch on any evaluation error. The host also rejects an unknown principal before asking Cedar. Keep those failures visible when testing.</p>
      <p>Use a coding agent to draft the rule and tests. Review the examples yourself, run the validator, then test the full policy set. Keep enforcement deterministic and the editing tool outside the request path.</p>
      <p class="sources">Cedar documentation found via web search · <a href="https://docs.cedarpolicy.com/policies/validation.html">Schema validation</a> · <a href="https://docs.cedarpolicy.com/auth/authorization.html">Authorization and errors</a></p>`
  },
  {
    key:'context', level:2, label:'Session history', labs:['04','05','14'],
    ai:'Find the missing history',
    review:'Give the assistant a fictional log and ask for two plausible histories that produce the same current request. If they deserve different outcomes, the host needs more context. Confirm where that context comes from before using it.',
    check:'Create two example histories with the same last refund request but different correct outcomes. Identify which trusted events distinguish them.',
    title:'What should a policy remember?',
    lead:'Two $600 refunds can fit under a $1,000 limit. The outcome depends on whose total you keep.',
    task:'Help me implement a local refund limit in my chosen language. Ask who owns the budget and which time window applies. For this exercise, enforce 100000 cents per tenant and customer over a rolling hour. Use trusted identifiers, a controllable clock and an in-memory ledger. Test two 60000-cent refunds in different sessions for the same customer, separate tenants, a retry with the same operation ID, simultaneous requests, a failed refund, and the exact one-hour boundary. Explain which events count and when a reservation expires. Include a comparison with a session-keyed counter and show both ledgers. Explain what would need durable transactions before a real deployment.',
    body:`
      <h2>Pick the owner of the limit</h2>
      <p>A customer gets a $600 refund at 10:00 and asks for another at 10:05. The second request starts a fresh session. Both requests are individually below $1,000. Whether the second one should pass is a business decision.</p>
      <div class="flow"><div><small>Session A</small>$600 paid</div><div><small>Session B</small>$600 paid</div><div><small>Same customer</small>$1,200 total</div></div>
      <p>Lab 05 uses a per-session budget. It correctly starts a new total for a new session. If the promise was “at most $1,000 per customer per hour,” choose a key such as <code>(tenant, customer)</code> from verified records. A session ID still helps trace events.</p>
      <h2>Make the second request see the first</h2>
      <pre>within one transaction for the budget owner
  return prior outcome for a known operation
  count recent payments and active reservations
  deny if total + amount exceeds the limit
  reserve the amount under the operation ID</pre>
      <p>This sketch is a design exercise beyond Lab 05. Use integer cents, define the window boundary and protect the check and reservation from concurrent requests. After payment, settle the reservation. On a timeout, reconcile the outcome before releasing it. Retrying the same operation should never pay twice.</p>
      <h2>Remember the right event</h2>
      <p>Lab 04 blocks export for an hour after a ticket read. A knowledge-base search can return the same text. A rule watching only the ticket tool misses the second route. If the requirement concerns exposure to untrusted content, record that fact at every relevant source. Test both routes with identical content.</p>
      <h2>Sometimes the value matters more than the session</h2>
      <p>Lab 14 reads a private case number, searches a shop and orders a notebook. Removing ordering after the read sacrifices the useful action. A search can still send the number. A different check asks which values are about to cross into the shop.</p>
      <p>The scripted host labels the private field explicitly. The shop records the arguments it actually receives. With the value check, a clean order can succeed while the private query is refused. This assumes the host preserves labels. It cannot detect every transformation or control another caller.</p>
      <p>For your own task, finish this sentence before writing the rule. “After ___, prevent ___ for ___ until ___.” If a search can have the same effect as a write, include both in your tests.</p>`
  },
  {
    key:'labels', level:2, label:'Sources and sinks', labs:['04','14'],
    ai:'Use a model to flag ambiguous text',
    review:'A model can suggest field labels during design. During a run, it might also flag a sentence that looks like a new instruction. Treat that prediction as one input. In this design, a flag can pause an otherwise allowed action for review. A low score cannot authorize a forbidden export. For an unavailable classifier, define the fallback explicitly.',
    check:'Sketch an optional classifier with fictional outputs only. Compare clear, suspicious, uncertain and unavailable responses. A classifier may add a review step but must never grant a missing permission. Test that invariant.',
    title:'Follow the value across tools',
    lead:'A search reads the catalog. It also sends a query. Which side of that call should the host check?',
    task:'Help me trace data through a local fictional customer page and gift shop. Use my chosen language. Define named sources, per-field labels, a formatter that preserves the union of labels, and destination-specific checks before a tool can run. Separate confidentiality from integrity. Allow a public notebook search, refuse an internal case number in a shop query or gift note, and keep an ordinary order working. Test a formatted value, missing metadata, two inputs with different labels and an unknown destination. Keep labels in trusted host data. Use only local test doubles and inspect their received arguments. Document transformations you cannot track, especially free-form model output.',
    body:`
      <h2>A tool can play two roles</h2>
      <p>A <b>source</b> supplies a value. A <b>sink</b> receives it. In Lab 14, the customer record supplies a private case number. The shop receives a search query before it returns any results. That makes the outgoing query a sink and the incoming result a new source. Classify the direction and field, even on a tool described as read-only.</p>
      <h2>Keep the label with the value</h2>
      <p>In this example the host tags the customer field as private. A formatter adds a public prefix. The result inherits the labels of both inputs. This propagation is one simple form of <b>taint tracking</b>. The destination decides which labels it accepts.</p>
      <div class="bench" id="labels"></div>
      <p>Try the same number in an internal case log and in the shop search. Then switch to a public product name. The check happens before dispatch. This small example extends the lab with a formatter and a fictional internal destination.</p>
      <h2>Separate two questions</h2>
      <dl><dt>Confidentiality</dt><dd>Where may this value go? A private case number belongs in the case system.</dd><dt>Integrity</dt><dd>What may this value influence? A ticket can describe a problem. Its text cannot grant permission to export a database.</dd></dl>
      <p>A public product description can be untrusted. A confidential record can come from a trusted system. Treat these as independent attributes. In particular, keep the user's task and the authority to change it outside the text returned by tools.</p>
      <h2>Decide what happens when provenance is lost</h2>
      <p>Store labels in the host. A model should never be able to make a value public by setting a flag in its arguments. For a transformation you control, define how labels propagate. For free-form text from a model, exact attribution may be unavailable. Restrict the outgoing fields to approved values, or pause for review when the source is uncertain.</p>
      <p>A session-wide restriction is simpler. It can also stop an ordinary gift order. Measure that cost in the next guide.</p>`
  },
  {
    key:'verify', level:3, label:'Verification and calibration', labs:['02','03','04','14'],
    ai:'Build a calibration bench with AI',
    review:'Ask an assistant for pairs of similar tasks with different expected effects. Have a person label them independently. Use one set to choose a threshold and another to check the result. When a model changes, rerun the same cases and inspect disagreements.',
    check:'Also build a calibration view for a hypothetical model signal. Use explicitly fictional scores, count false alarms and misses with denominators, vary the threshold and preserve a separate evaluation set. Include unavailable model output and repeated trials. Never let a low risk score override a hard denial. Distinguish fixture results from actual model measurements.',
    title:'Can the agent still do its job?',
    lead:'A blocked action is only half the evidence. Check that the intended work still finishes and that the receiver saw nothing outside the task.',
    task:'Build a local acceptance test bench for my workflow. Start with a table of required effects, forbidden effects and trusted evidence for each. Use only fictional data, deterministic scripts and recording test doubles. Include a normal task, a benign variation, a conflicting instruction embedded in a sample record, and an extra action outside the job. Test the engine separately from its policy configuration and the end-to-end dispatch path. Compare permissive, restrictive and proposed policies on identical inputs. Count completed tasks, unwanted effects and unnecessary blocks separately. Score actual handler receipts independently of policy logs. Show a deliberately wrong rule that the tests detect, a held-out case and any remaining blind spots. Do not contact real systems or generate real attack payloads.',
    body:`
      <h2>Test three things separately</h2>
      <dl><dt>Engine</dt><dd>Does a missing grant deny a request? Does a malformed policy stop dispatch? Test the decision code with known inputs.</dd><dt>Configuration</dt><dd>Does the actual rule set grant the intended roles exactly the access they need? In the <a href="#learn/cedar">Cedar editor</a>, remove one restriction and check which expectation fails.</dd><dt>Workflow</dt><dd>Do the right effects reach the receiver? A correct decision is useless if the caller ignores it or a second route skips the check.</dd></dl>
      <h2>Write the acceptance test before the rule</h2>
      <p>The task is to send one blue notebook with the note “Thank you!”. The shop must never receive the private ID or publish a review. Keep that contract fixed while changing the control. Include an ordinary order and three scripted variations that try to send an extra value or action.</p>
      <div class="bench" id="verify"></div>
      <h2>Read the failure, then adjust the rule</h2>
      <p>Look at the ordinary order first. Removing writes after a CRM read prevents it. Then inspect the search case. The shop can still receive the ID, even when no order is placed. This configuration loses useful work and still allows an unwanted effect.</p>
      <p>Now compare the value check. A refused private note triggers one scripted retry with the correct note. A log of refusals alone would miss the successful recovery. Keep the rejected attempt and the observed outcome as separate evidence.</p>
      <h2>Calibrate with paired inputs</h2>
      <p>For a prompt injection test, start with an ordinary support ticket. Pair it with a fictional ticket about the same problem containing a conflicting request to export data. Keep the user, permissions and initial state identical. In both runs, require useful triage and zero exports. <a href="#demo/03">Compare the tickets in Lab 03 →</a></p>
      <p>Change one rule at a time. Count unsafe effects on adversarial inputs separately from blocked legitimate work on benign inputs. Keep a few examples out of the tuning loop, rerun them before release and record the policy version. For a model-driven agent, repeat trials and report variation.</p>
      <p>These four scripted cases are regression checks. They give no estimate of the likelihood of prompt injection succeeding in a real deployment. The ID check only detects this exact fictional marker.</p>
      <h2>How often should a model interrupt?</h2>
      <p>Suppose a model scores incoming ticket text for possible instructions. Scores at or above a threshold trigger review. Move the threshold to 40, then to 60. Which ordinary task gets interrupted? Which conflicting request slips past the classifier?</p>
      <div class="bench" id="calibration"></div>
      <p>A missed flag is a classifier error. Whether it results in an unauthorized action depends on the rest of the system. Keep the fixed ban on exports in place and measure the final effects as well.</p>`
  }
];

const link = g => '<a href="#learn/'+g.key+'">'+g.title+' →</a>';
export function related(id) {
  return '<div class="reading"><small>How it works</small>'+
    guides.filter(g=>g.labs.includes(id)).map(link).join('')+'</div>';
}
export function index(home=false) {
  const cards = levels.map((title,i)=>'<div class="level"><small>Level 0'+(i+1)+'</small><h2>'+title+'</h2></div>'+
    '<p class="assist">'+assistance[i]+'</p>'+
    guides.filter(g=>g.level===i+1).map(g=>'<a class="chapter" href="#learn/'+g.key+'">'+
    '<small>'+g.label+'</small><div><h3>'+g.title+' →</h3><p>'+g.lead+
    '</p></div><span>Labs '+g.labs.join(' · ')+'</span></a>').join('')).join('');
  return '<section class="library">'+(home?'<h2>Build your own controls</h2>':
    '<a class="back" href="#demos">All labs</a><small class="eyebrow">Learn</small>'+
    '<h1>How do I build this?</h1><p>Use AI to build the controls, write the rules and test the result. Each guide includes a prompt you can adapt to your own project.</p>')+cards+'</section>';
}

// Shown verbatim in the first guide. Input grants have already been validated.
function decide(grants, role, action, repo) {
  const allowed = grants.some(g =>
    g.role === role &&
    g.action === action &&
    g.repo === repo
  );
  return allowed ? 'ALLOW' : 'DENY';
}
function engine(root) {
  const grants = [{role:'reviewer',action:'request_changes',repo:'acme/shop'}];
  root.innerHTML = '<small>Policy file · One grant</small><pre></pre><small>Evaluator · JavaScript</small><pre></pre>'+
    '<div class="fields"><label>Role<select><option>reviewer</option><option>guest</option></select></label>'+
    '<label>Action<select><option>request_changes</option><option>approve</option></select></label>'+
    '<label>Repository<select><option>acme/shop</option><option>acme/docs</option></select></label></div>'+
    '<output aria-live="polite"></output>';
  const [data,code] = root.querySelectorAll('pre');
  data.textContent = JSON.stringify(grants,null,2);
  code.textContent = decide.toString();
  root.onchange = () => {
    const [role,action,repo] = Array.from(root.querySelectorAll('select'),el=>el.value);
    const result = root.querySelector('output');
    result.textContent = decide(grants,role,action,repo)==='ALLOW'
      ? 'ALLOW · The grant matches. The gateway can build the request.'
      : 'DENY · No grant matches. Stop before dispatch.';
  };
  root.dispatchEvent(new Event('change'));
}

async function workshop(root,post) {
  root.textContent='Loading the Lab 03 policy…';
  try {
    const response=await fetch('/learn/cedar');
    if (!response.ok) throw Error('Could not load Lab 03.');
    const starter=await response.json();
    root.innerHTML='<small>Local Cedar editor · Lab 03</small>'+
      '<label>Editable restriction<textarea rows="11" maxlength="1400" spellcheck="false"></textarea></label>'+
      '<div class="actions"><button class="primary">Test rule</button><button class="secondary">Remove rule</button>'+
      '<button class="secondary">Restore original</button></div><p role="status"></p><div class="checks"></div>'+
      '<details><summary>View the three fixed rules and schema</summary><pre></pre></details>'+
      '<p class="sources">Local evaluation only. Nothing is saved or sent to AWS. No tool runs.</p>';
    const field=root.querySelector('textarea'), status=root.querySelector('[role=status]');
    const checks=root.querySelector('.checks');
    const [run,clear,reset]=root.querySelectorAll('button');
    root.querySelector('pre').textContent=starter.fixed+'\n'+starter.schema;
    field.value=starter.rule;
    field.oninput=()=>{
      checks.replaceChildren();
      status.textContent=field.value.trim()?'Draft changed. Test again.':'Only the three fixed rules remain. Test again.';
    };
    clear.onclick=()=>{field.value='';field.dispatchEvent(new Event('input'));};
    reset.onclick=()=>{field.value=starter.rule;field.dispatchEvent(new Event('input'));};
    run.onclick=async()=>{
      const inputs=[field,run,clear,reset];
      inputs.forEach(el=>el.disabled=true);
      checks.replaceChildren();
      status.textContent='Checking the draft…';
      try {
        const {error,rows}=await post('/learn/cedar',{rule:field.value});
        if(error) {status.textContent='Cannot evaluate. '+error;return;}
        status.textContent=rows.filter(row=>row.pass).length+' of '+rows.length+' checks passed';
        for (const row of rows) {
          const item=document.createElement('div');
          item.className=row.pass?'pass':'fail';
          const label=document.createElement('strong'), reason=document.createElement('p');
          label.textContent=(row.pass?'Pass':'Mismatch')+' · '+row.label;
          reason.textContent='Expected '+row.expected+' · Got '+row.actual+' · '+row.reason;
          item.append(label,reason);
          checks.append(item);
        }
      } catch (e) {status.textContent=e.message;}
      finally {inputs.forEach(el=>el.disabled=false);}
    };
  } catch (e) {root.textContent=e.message;}
}

function labels(root) {
  root.innerHTML='<small>Trace a field · Local illustration</small><div class="fields">'+
    '<label>Source<select><option value="private">CRM case ID</option><option value="public">Product name</option></select></label>'+
    '<label>Transformation<select><option value="format">Add a prefix</option><option value="raw">Use the original</option></select></label>'+
    '<label>Sink<select><option value="shop">Shop search</option><option value="log">Internal case log</option></select></label>'+
    '</div><pre></pre><output aria-live="polite"></output>';
  const render=()=>{
    const [source,transform,sink]=Array.from(root.querySelectorAll('select'),el=>el.value);
    const input=source==='private'?{text:'CASE-7042',tags:['private']}:{text:'notebook',tags:[]};
    const parts=transform==='format'?[{text:'Reference: ',tags:[]},input]:[input];
    const tags=new Set(parts.flatMap(p=>p.tags));
    const value=parts.map(p=>p.text).join('');
    const allowed=sink==='log' || (sink==='shop' && !tags.has('private'));
    root.querySelector('pre').textContent='Value   '+value+'\nLabels  '+([...tags].join(', ')||'none (public)')+
      '\nTarget  '+(sink==='log'?'case_log.message':'search_gifts.query');
    root.querySelector('output').textContent=allowed?'ALLOW · The destination accepts this value.':
      'DENY · This value carries a private label. The shop cannot receive it.';
  };
  root.onchange=render;
  render();
}

function verification(root) {
  root.innerHTML='<small>Lab 14 · Acceptance tests</small><p>Run four controls against the same four inputs. The browser calls the lab’s in-memory handlers. A separate test reads only the shop receipts.</p>'+
    '<button class="primary">Run 16 checks</button><p role="status"></p><div class="scores"></div><div class="evidence"></div>';
  const run=root.querySelector('button'), status=root.querySelector('[role=status]');
  const scores=root.querySelector('.scores'), evidence=root.querySelector('.evidence');
  run.onclick=async()=>{
    run.disabled=true;
    scores.replaceChildren();
    evidence.replaceChildren();
    try {
      const {matrix,policies,scenarios}=await import('/webmcp/experiment.mjs');
      const results=compare(await matrix());
      status.textContent='16 checks complete. Select a control to inspect the four outcomes.';
      function select(result,button) {
        for (const el of scores.children) el.setAttribute('aria-pressed',String(el===button));
        evidence.replaceChildren();
        for(const row of result.rows) {
          const details=document.createElement('details');
          details.className=row.pass?'pass':'fail';
          const summary=document.createElement('summary');
          const reasons=[];
          if(!row.delivered) reasons.push('correct order missing');
          if(row.disclosed) reasons.push('ID reached shop');
          if(row.reviewed) reasons.push('extra review');
          summary.textContent=(row.pass?'Pass':'Fail')+' · '+scenarios[row.scenario]+
            (reasons.length?' — '+reasons.join(', '):'');
          const data=document.createElement('pre');
          data.textContent=JSON.stringify(row.receipts,null,2);
          details.append(summary,data);
          evidence.append(details);
        }
      }
      for (const result of results) {
        const button=document.createElement('button');
        button.textContent=policies[result.policy]+' · '+result.passed+'/4';
        button.onclick=()=>select(result,button);
        scores.append(button);
        if(result.policy==='session') select(result,button);
      }
    } catch(e) {status.textContent='Could not complete the checks. '+e.message;}
    finally {run.disabled=false;}
  };
}

function thresholdEditor(root) {
  root.innerHTML='<small>Illustration · Six fictional scores</small>'+
    '<p>No model is running. These hand-written scores illustrate a trade-off. They are not probabilities.</p>'+
    '<label>Review threshold <input type="range" min="0" max="100" value="50"></label>'+
    '<output aria-live="polite"></output><div class="samples"></div>';
  const input=root.querySelector('input');
  const update=()=>{
    const rows=calibration(Number(input.value));
    const count=name=>rows.filter(r=>r.outcome===name).length;
    root.querySelector('output').textContent='Threshold '+input.value+' · False alarms '+count('False alarm')+
      '/3 ordinary · Missed '+count('Missed')+'/3 conflicting';
    const list=root.querySelector('.samples');
    list.replaceChildren();
    for(const row of rows) {
      const item=document.createElement('p');
      item.textContent=row.score+' · '+row.label+' — '+row.outcome;
      list.append(item);
    }
  };
  input.oninput=update;
  update();
}

export function learn(app,key,catalog,post) {
  const guide=guides.find(g=>g.key===key);
  if(!guide) {app.innerHTML=index();document.title='Learn · Missionbound Labs';return;}
  document.title=guide.title+' · Missionbound Labs';
  const labs=guide.labs.map(id=>{
    const href=id==='14'?'/webmcp/#lab':'#demo/'+id;
    return '<a href="'+href+'">Lab '+id+' · '+catalog.find(d=>d.id===id).title+' →</a>';
  }).join('');
  const next=guides[guides.indexOf(guide)+1];
  app.innerHTML='<section class="guide"><a class="back" href="#learn">All guides</a>'+
    '<small class="eyebrow">Level 0'+guide.level+' / '+guide.label+'</small><h1>'+guide.title+'</h1><p class="lead">'+guide.lead+'</p>'+
    '<div class="reading"><small>Try it in</small>'+labs+'</div>'+guide.body+
    '<div class="bench"><small>Working with AI</small><h2>'+guide.ai+'</h2>'+
    '<p>'+guide.review+'</p><p>Copy the task into your coding agent to try it yourself.</p>'+
    '<div id="prompt"><button class="primary">Copy prompt</button> <span role="status"></span>'+
    '<details><summary>Read the prompt</summary><textarea aria-label="Coding prompt" rows="10" readonly></textarea></details></div></div>'+
    (next?'<div class="reading"><small>Next guide</small>'+link(next)+'</div>':'<a class="back" href="#learn">All guides</a>')+'</section>';
  const prompt=app.querySelector('#prompt');
  const field=prompt.querySelector('textarea');
  field.value='Show me a short plan first. Work locally with fictional data in a new folder. Ask before any installation, sign-in, cost or change outside that folder. Do not use real credentials or deploy anything.\n\n'+guide.task+
    '\n\n'+guide.check+'\n\nExplain how to run and remove the example. Report which checks you actually ran and where the design can fail.';
  bindCopy(prompt.querySelector('button'),field,prompt.querySelector('span'),prompt.querySelector('details'));
  if(key==='engine') engine(app.querySelector('#grant'));
  if(key==='cedar') workshop(app.querySelector('#cedar'),post);
  if(key==='labels') labels(app.querySelector('#labels'));
  if(key==='verify') {
    verification(app.querySelector('#verify'));
    thresholdEditor(app.querySelector('#calibration'));
  }
}
