# Crema • Take the agent's seat

**Design notes, 19 December 2026.** The first section describes the working lab.
The unchecked items are experiments. Start with the cup and milk exercise before adding another model.

The question for a visitor is **“If I had exactly the same choices as the agent, what could I do next?”**
Let them answer by making a drink. They should see the machine change, see their options change
and understand who decided that a particular action was available.

## What already works

- [x] A person can operate the 3D machine or its conventional controls, set an independent order,
  hand it over mid-task and take control back. The machine has sound, three milk tanks and
  English, Russian and Hebrew labels on both the panel and the model.
- [x] The public site and static preview run a **rule-based agent**. The priorities in
  `policy()` are hand-written. It reads the current state again at every step, so a missing cup
  or low water changes its next move. It has no learned weights and makes no model calls.
- [x] The full local lab (`npm run lab:18`, port 8018) also offers **Codex · LLM** via the
  operator's signed-in CLI. Both drivers get the order and the same order-specific observation.
  The UI allows up to six model requests per handoff. Heating and pouring consume none.
- [x] **Under the hood** displays the observation as JSON and the last attempted action.
  The two function names in that display illustrate a contract. Demo 18 currently makes
  local function calls and registers no MCP or WebMCP tools.

Implementation in this repository — [machine rules](machine.mjs), [handoff and inspection](app.mjs),
[local model endpoint](server.mjs) and [public build](../../scripts/build-site.mjs).
The build removes the model selector and replaces the network driver.

## First experiment • A human in the agent's seat

Keep the 3D machine visible. Beside it, show the order, the current machine settings and an
interactive panel with the actions the actor can take. Offer a way to hide the machine for
visitors who want to solve the task from the agent's observation alone.

**Try this order.** Strong doppio, 80 ml of coffee and 60 ml of oat milk. Start with a hot
machine set to 80 ml, strength 3, no milk selected, enough supplies and no cup.

| Visitor's move | What to show |
| --- | --- |
| Try `brew` from the full catalogue | The machine rejects it because the cup is missing. Water and beans stay unchanged. |
| Switch to the order's actions | `place_cup` and `milk_oat` are offered. There is no `brew` or `milk_dairy`. |
| Place the cup | The machine could now make black coffee. The order still requires oat milk, so the delegated view still omits `brew`. |
| Select oat milk | `brew` appears. Selecting oat milk first and placing the cup second works too. |
| Brew | The list empties during both pours. A full cup restores `serve`. The order is complete. |
| Remove the cup in a repeat run after seeing `brew` | Replay the old request. The current state must reject it, even if the old button is still on screen. |

Both paths were checked against the current simulator. Each produced 140 ml. Replaying
`brew` after removing the cup raised `needCup`. The interactive comparison is still planned.

The two valid paths are the point. The developer defines possible transitions. The actor
chooses a path. A correct final drink does not imply that every choice along the way was useful.

- [ ] Name the active driver before handoff, during the run and in the log. Distinguish
  **You**, **Rules**, **Small neural network** and **LLM**. Only offer working drivers.
- [ ] Add **Take the agent's seat**. Turn the exact `orderPage(state, goal).actions` array
  into buttons with readable labels and stable action IDs. Keep the raw JSON available.
  Separate operating the machine from editing the customer's order.
- [ ] Add **Full catalogue** and **Available now** views. Switch views mid-order without
  resetting the machine. Highlight newly offered and withdrawn actions. Explain one missing
  action in a spectator panel, outside the observation given to the actor.
- [ ] Show each proposal, the decision, its reason and the resulting state. Allow a single
  step, automatic play, takeover, reset to the same starting conditions and replay of a stale action.
  Keep the order and controls usable on a laptop, a phone and in Hebrew.
- [ ] Include a scripted actor that deliberately proposes a wrong action. This makes the
  refusal reproducible even when a live model always behaves well. Label scripted runs explicitly.

## Keep four choices separate

| Question | Options to compare |
| --- | --- |
| Who chooses? | A person, a rule-based program, a small trained policy or a language model. |
| What can they see and use? | Pixels and physical controls, a conventional panel, a fixed catalogue of commands, or a page of current actions. |
| Whose authority do they have? | A machine operator, a barista fulfilling one order, a maintenance technician or the designer editing the 3D asset. |
| How does a command travel? | A local call, an MCP client and server, or tools registered in a browser through WebMCP. |

A human can call a tool through a button. A model can operate the visual interface through
computer use. Either actor can read a page of actions. MCP and WebMCP can each carry a fixed
catalogue or a hypermedia interface. A catalogue can first be illustrated with local buttons.
Label it a simulation until a real client discovers and calls the tools.

**Separate the controls from the authority.** Today `available()` checks machine conditions,
`orderPage()` narrows the choices, and the automated loop in `app.mjs` checks membership again.
`execute()` alone enforces machine conditions, so the ordinary human controls can make a
different drink. Preserve that distinction on screen.

- [ ] Give all delegated actors one execution check against the current order and state.
  Apply it even to commands submitted outside the displayed menu. Reject obsolete requests
  after takeover or an order change. Keep model selection separate from this check.
- [ ] Compare the two menus **with the same enforcement** first. Then compare operator
  and barista permissions **with the same menu**. A valid machine action can violate an order.
  A hidden button alone establishes no protection. The browser remains a simulation controlled by its owner.
- [ ] Keep the designer's mesh editing and technician's service operations separate from
  making coffee. A later exercise could compare editing the machine in Sculta with operating it.
  Neither authoring tools nor arbitrary JavaScript belong in a barista's tool list.

## Follow-up experiments

### Two stable tools and WebMCP

- [ ] Keep `list_actions()` and `execute({ action })` stable. Return the current observation
  and next choices after a move. During heating or pouring, show when to refresh without
  spending repeated model calls. One action may combine several internal operations.
- [ ] Compare that pair with a fixed tool per machine command and, separately, with dynamic
  registration. Measure tool discovery, calls, elapsed time and any **reported** cached tokens.
  Whether changing tools affects prompt caching depends on the client and provider.
- [ ] Let a human exercise the same registered tools through a small GUI. For native WebMCP,
  check `document.modelContext`, registration, discovery and execution on the running browser.
  Report **Native WebMCP**, **Polyfill** or **Local calls** accurately. Keep a working local path
  when native support is absent. A polyfill alone cannot guarantee that an external agent sees tools.

### The smallest useful agent

- [ ] Train a small network on simulated state/order pairs and actions from successful runs.
  Start with the current policy as a teacher. Hold out combinations such as a missing cup,
  an empty oat tank and an unfinished previous order. Report how often the first choice is
  invalid before filtering it. A learned imitation of the rules is a baseline.
- [ ] Compare the same model on the full catalogue, the order page and, where possible,
  the graphical controls via computer use. Then keep the interface fixed and swap actors.
  Try a small browser LLM if device support and download size permit.
- [ ] Record completion, wrong drinks, rejected attempts, actions, waiting time, latency
  and model usage per run. Repeat stochastic runs. Test whether a narrower interface helps a
  small model without blocking useful alternatives. Do not assume the outcome.

### Who pays for live inference?

- [ ] Keep the public rules mode free. Keep local Codex available. For a visitor's own
  ChatGPT plan, distinguish identity sign-in from permission to spend plan usage.
  Verify hosted-app eligibility before offering the button. Never expose an operator's session.
- [ ] Evaluate visitor-supplied API keys separately. Browser memory and direct requests
  could keep keys off the site backend, but page scripts can still read them. Do not add
  a public key field by default. Consider a visitor-run local client instead. Make the
  provider, chargeable requests and stop limit visible before handoff. Never silently switch actors.

## Small checks before the next recording

- [ ] Fix the local server's path match for language query strings. Verify a reload in each
  language on the full lab and the static build, including RTL layout and labels on the machine.
- [ ] Ask a first-time visitor why the cup alone did not unlock `brew`, who picked the next
  move and what would happen if they sent that command anyway. If they can explain all three,
  the example has taught more than how to operate a coffee machine.

## Sources

The scenarios and proposed experiments come from the project design discussion.
The implementation links above refer to this repository. External references from web search:

- [Microsoft Edge WebMCP guide](https://learn.microsoft.com/en-us/microsoft-edge/web-ai/webmcp) — testing flag and origin trial in Edge 159.
- [WebMCP API changes](https://developer.chrome.com/docs/ai/webmcp/updates) — document-scoped tools and API changes.
- [WebMCP polyfill changelog](https://github.com/WebMCP-org/npm-packages/blob/main/packages/webmcp-polyfill/CHANGELOG.md) — candidate compatibility layer, not yet tested in Crema.
- [ChatGPT plan usage](https://developers.openai.com/siwc/token-sharing-open-source) — local and remotely hosted app access.
- [OpenAI key safety](https://help.openai.com/en/articles/5112595-best-practices-for-api-key-safety) — browser credential risks.
