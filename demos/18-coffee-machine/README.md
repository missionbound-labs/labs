# Demo 18 • Crema, a 3D coffee machine

Can an agent finish a drink you started? Try changing one setting, then hand over the machine.
Both of you operate the same controls. The machine determines which actions make sense now.

The [experiment plan](PLAN.md) describes how a visitor could take the agent's seat
and compare different actors, interfaces and permissions.

## Agent setup

Give your coding agent [these setup instructions](AGENT-PROMPT.md). The offline driver needs no account.

## Run

Use Node.js 22+, npm and a modern browser with WebGL 2 and JSON module support. From the repository root run

```sh
npm ci
npm run lab:18
```

Open [Crema on your machine](http://127.0.0.1:8018/). Keep the terminal open. Stop with Ctrl+C.
Switch between English, Russian and Hebrew in the header. The interface, past events and
3D controls update in place, even during a pour. Share a language with `?lang=en`, `?lang=ru`
or `?lang=he`. The simulation keeps the same action IDs in all languages. Reloading starts
a new session. For a fast text-only handoff, run
`node demo.mjs` from this folder. Run `node --test test.mjs` here to check the rules.

## Two cafés, one stream of customers

Start the local server and open [the café comparison](http://127.0.0.1:8018/cafe).
Use the port printed by the server. This browser experiment opens in English (`?lang=ru` for Russian) and has
one barista, an oven, an automatic coffee machine and a till per shop. Both get
the same 24 tickets, including arrivals, recipes and patience. Change the shift
or traffic level to try another stream. Pause, step a second, scrub the timeline,
or jump to the first different decision. Select an arrival time to replay a guest.

The rules manager takes the oldest actionable order and starts coffee first
when either appliance would work for that order. The network scores each legal
task using 12 features and eight hidden units. Neither sees future tickets.
The simulator owns the clock, legal actions, resource locks and payment. A guest
can receive a complete order exactly at their deadline. Late orders earn nothing.
Average wait includes served guests only. The comparison ranks by served count,
then lower mean wait. Revenue is separate. This is a toy queueing model with
invented timings and prices, and the apparent winner can change with traffic.

[Training](cafe-train.mjs) selects and mutates networks for 32 generations using
16 separate shifts (seeds 7000–7015). Each served guest earns 100 training points
minus a quarter point per second waited. Run `node cafe-train.mjs` in this folder
to regenerate `cafe-weights.json`. The comparison uses fixed weights, seeds 1–5
and the [same simulator](cafe.mjs) as training. No external inference is used.

## Try it

1. Press the brass power switch to the left of the gauge. Drag the left dial to change strength and the right dial to set volume. A click cycles a dial. Drag the background to orbit, scroll to zoom, or use the controls below the machine.
2. Once the water is hot, press the brass cup switch to the right of the gauge. Watch the pressure, water, beans and coffee level. Click the cup to take it. The control below puts an empty one back.
3. Compare **Manual controls** with **Agent order**. Pick Lungo with dairy milk for the agent. Its preview shows 110 ml of coffee plus 60 ml of milk, 170 ml in total. The manual **Brew** button still shows the machine's own volume. Choose **Algorithm** for the offline driver and press **Place order** to hand over. A matching full cup already satisfies the order. For a different order the driver can serve the previous cup first.
4. Watch **Activity** for each step. **Take control** takes control back. A pour already in progress finishes, and a pending model response is ignored. **Under the hood** shows the goal, current observation, offered actions and latest attempted command, including rejected manual attempts.

For a useful comparison, remove the empty cup, try brewing and inspect the offered actions.
Hand over and see when `brew` becomes available.

## Can the same barista use another machine?

Start the local lab and open [/transfer](http://127.0.0.1:8018/transfer) on its port.
This experiment opens in English (`?lang=ru` for Russian). It changes one rule on the same 3D model. Machine B
accepts water only while switched off. Start with an empty tank. Watch the original
barista, enable the adapter and replay the same order. Switch back to A to check
whether the new behaviour still works there.

The browser trains three variants on the same teacher demonstrations from B.
On the live chart, press **Train** to run or **+1 order** to advance one order.
Each learner keeps its weights and rehearses the current demonstration eight times.
After each order the browser tests all three on both machines. Pick a point on
the chart and a learner, then press **Watch** to replay that checkpoint.
Switching machines changes the test, keeping all learned weights. Changing the
set, length or training method resets training. Past points replay saved weights.

**Whole set at once** preserves the batch comparison. It makes eight shuffled
passes over all examples together. This different order can produce a different
score at the same number of orders.

### Why did all 48 orders fail?

Open [the lesson 11 replay](http://127.0.0.1:8018/transfer?case=11) on the local
lab port. It independently replays the scratch network on machine B with seed 1.
Select lessons 9–12, then inspect the eight passes of lesson 11. Compare the raw
scores for setting the volume and switching off at the same full-tank state.
All 48 tests need the dial changed from 40 to 120 ml, so one repeated mistake can
cost the entire test suite. The scores are relative preferences, not probabilities.

Two controls answer different questions. One keeps the network frozen and uses
its second choice once per affected test, at the first power-off with enough water.
The other retrains from the same first ten lessons with an 80 ml order in place
of 40 ml. The extra teacher action changes the training sequence too. These
comparisons describe this run only.
Full fine-tuning changes a copy of the original network. The removable adapter adds
four hidden units whose scores start at zero, leaving the original weights frozen.
The third network starts from random weights. The original scorer stays available.

Run `node transfer.mjs` here for all five batch seeds. Each score counts completed orders
within ten actions. The largest volume is reserved for evaluation, crossed with
three strengths, four milk choices, two power states and two tank levels. The 3D
view replays one of these trials. This measures adaptation to an offer constraint
with known action types and engineered features. The machine still checks the
recipe and the network never sees the pixels. The result cannot predict how many
examples an unfamiliar real appliance would require.

## Try the neural agent

Remove the cup and order a Maxi with oat milk. Select **Neural net** and expand **Next choice**.
Each number is a relative score for one currently offered action. Try turning the machine on
yourself, or let the network take over. It waits while the machine heats and pours. Watch the
next choice change as actions become available. The log records the actor for each move.

The rules and neural agents work entirely in the browser. The local lab checks for Codex at runtime.

In **Manual controls**, tap a milk gauge to select that tank. Tap another to switch,
or tap the selected tank again for black coffee. The milk dropdown follows the gauges.
This does not change the separate agent order.
Training runs separately. To reproduce the included weights from this directory, run
`node train.mjs`, then `node --test test.mjs`. Training overwrites [weights.json](weights.json).
Reload the lab to pick up new weights. No model service, GPU or third-party ML library is needed.

[Training](train.mjs) uses a fixed seed and the rules agent as a teacher. With the shipped volumes,
640 simulated orders give 3,477 decisions. Training excludes the largest size (120 ml), including
its action, and skips observations with both a missing cup and an empty oat tank.
The test suite exercises 48 orders in four starting conditions. Some cases resemble training.

[Inference](neural.mjs) scores each offered command with the same 22 → 12 → 1 network
(288 learned parameters). The inputs describe the machine, whether resources and settings meet
the order, the action family and whether its argument matches the target. The hidden layer uses
tanh. The highest score wins. The model can use a new volume through the same matching feature.
This is imitation learning with hand-designed features, not evidence of general reasoning.
The machine still checks actions. The network cannot grant itself new options, and it never
falls back to the teacher. A ten-step limit returns control if an offline agent gets stuck.

## Change the volume dial

[volume.json](volume.json) in this demo is the single editable list of coffee volumes.
Each row gives the base volume, default strength for an order and three display names.
The 120 ml row is an example. To add another position, append a row to `options`
(insert a comma after the previous row). For example:

```json
{ "ml": 140, "strength": 1, "name": { "en": "Large", "ru": "Большой", "he": "גדול" } }
```

Keep volumes in increasing order. Use whole millilitres up to 300, strength 1 to 3,
and existing volumes for `initialMl` and `orderMl`. Save, then reload the local lab.
The static preview needs a fresh `npm run build`. Edit the source file rather than the build output.

- Turn the right dial by clicking or dragging. The number on its face and the panel follow
  the same stops. The left dial still has three strengths.
- The panel's minus and plus buttons change the machine. The recipe cards set the order
  independently. Leave the machine at 40 ml, select Maxi and open **Under the hood**.
  Expand **Volume settings** to compare the source JSON with the available `size_120` action.
- Hand over to the algorithm. Watch the dial change to 120. The action disappears once selected.
  Milk adds 60 ml to the base volume.

The browser derives the controls from the specification on load. The build checks and ships the
same JSON. Only the volume selector uses this specification so far. The shell mesh stays fixed.

## Milk and sound

The three side tanks hold 180 ml each. From left to right they contain dairy, oat and soy.
Click a bottle or use the lower selector to change the machine setting. Click the same bottle
again for black coffee. The three gauges below the selector show the remaining volumes.
**Refill** tops up the selected tank. The log identifies who refilled it and shows the
old and new amounts. The coffee dial sets the base volume. Milk adds 60 ml, so a 40 ml
espresso with oat milk yields 100 ml. Both pours lock the controls until the cup is ready.

Try this by hand. Top up water and beans, choose 40 ml, mild strength and oat milk.
Take each finished cup and put an empty one back. After three cups the oat gauge reads
120, 60 and finally 0 ml. A fourth oat drink requires a refill. Black coffee still works.
Water and beans are charged at the start of extraction (7, 10 or 14 g by strength).
Milk is charged when frothing starts, while the bottle animates the pour. Turning the
machine off and on, rotating it and restoring the view preserve supplies. Resetting
the machine or reloading the page starts a fresh simulation.

The milk selector in **Agent order** sets the order independently. Try choosing dairy on the
machine and oat for the order. The agent can switch to oat and refill that tank. The delegated
action list excludes substitute milk and withholds brewing until the settings match. The
observation panel shows that order-specific list. These are simulated ingredients and controls.

The speaker button toggles locally synthesized Web Audio effects. Sound starts on interaction.
The browser remembers the mute setting when local storage is available.

```mermaid
flowchart LR
    State[Machine state] --> Page[Observation and available actions]
    Page --> Actor{Who chooses?}
    Actor --> Human[Human]
    Actor --> Local[Local policy]
    Actor --> Neural[Neural net]
    Actor --> LLM[Codex]
    Human --> Check[Check current actions]
    Local --> Check
    Neural --> Check
    LLM --> Check
    Check -->|allowed| State
    Check -->|unavailable| Refuse[Reject without changing state]
    State --> View[3D scene and controls]
```

## Try WebMCP

Choose an actor and an **Agent interface** separately. For a free walkthrough pick **Rules**,
**WebMCP** and an oat Doppio. Start the order and expand **Calls**. Each row shows the path
used at that moment. Expand a row for the observation. Look for the first appearance of
`brew` and the empty menu after pouring begins. Reset and repeat with **Direct** to compare
the same actor reading `orderPage` and calling `perform` in the simulator.

The query `?via=webmcp` preselects the browser route without starting the order.
**Native** means the page registered tools on the browser's `document.modelContext`.
**Polyfill** means Crema used its own page-scoped implementation of registration,
discovery and invocation. It leaves the document API untouched. External browser agents
cannot discover those local tools. A failed native invocation never triggers a local retry.
While an agent is running the page supplies a one-use turn ID for its own calls. This
internal field is omitted from the teaching trace. External clients should omit it too.

Open **Under the hood** to read the menu or try a move. With native support you can also
inspect the WebMCP panel
in Chrome DevTools. For browser setup see the [Chrome WebMCP guide](https://developer.chrome.com/docs/ai/webmcp)
and [API updates](https://developer.chrome.com/docs/ai/webmcp/updates) (both found via web search).
Use HTTPS or loopback. If Chrome requires its testing flag, enable
`chrome://flags/#enable-webmcp-testing` and relaunch. For Edge 159+ see the
[Microsoft testing guide](https://learn.microsoft.com/en-us/microsoft-edge/web-ai/webmcp) (web search).

Three tools are registered: `list_actions` reads, `set_order` chooses the drink and `execute` makes one move.

An agent that reads your words can take the whole order. Ask it for "something big and strong, but no
cow's milk". It can send `set_order` with `{"ml":120,"strength":3,"milk":"oat"}`, and the recipe changes on the
page as if you had pressed the buttons. **Activity** names WebMCP as the one who set it. Then ask for half a
litre with almond milk. The machine has neither, so `set_order` returns `ok:false` with the values on offer,
Activity shows what was refused, and the order stays as it was. By hand, without an agent:

1. Run `list_actions` with `{}`. It returns the current goal, machine state and action IDs.
2. Run `execute` with `{"action":"power_on"}`. The new observation includes the remaining
   heating time in `refreshAfterMs`. Wait, then read again.
3. For the default Doppio, send `size_80` and `strength_3` one at a time using the same
   argument shape. Pick `brew` when it appears. Watch the 3D machine and activity log.
4. Try repeating `brew` during pouring. It returns `ok:false` and the current observation.
   Check again after the indicated delay, including the frothing phase for a milk order.
   Stop at `orderReady:true`. The customer can collect the cup.

The tool names stay fixed. [The adapter](webmcp.mjs) checks each move against the live order,
including changes made by a human. While a built-in agent owns the machine, `agentBusy` is true,
the external action list is empty and `set_order` is refused with `agent_busy`. Setting an order while the
machine heats or pours changes only the order: the cup in progress is finished as it was started. These tools
operate only on this tab's simulation. They cannot start Codex, edit the scene or reset the machine.

`set_order` takes exactly three values, each from the list on the machine. The code checks them itself, because a
browser may pass on input that breaks the schema. It cannot check that the agent understood you: a wrong but
offered drink is a valid order, so look at the recipe on the page.

## Optional live model

**Codex · LLM** is always visible. Select it to connect or to choose a ready driver.
If the helper is unavailable, the dialog includes a copyable setup prompt and the
[official installation guide](https://github.com/openai/codex#quickstart) found via web search.
Run `npm run lab:18 -- --connect --orders` on the browser's computer for the optional helper on
127.0.0.1:8518. Allow local network access if prompted. While the dialog is open and
visible, the page retries four seconds after a failed check. Returning to the tab also
checks readiness. A successful check closes the dialog and selects Codex.
Select a recipe and press **Confirm order**. Watch the machine and activity log in the same tab.
The browser remembers a successful connection for future readiness checks. **Forget local connection**
stops those checks. Stop the helper with Ctrl+C to revoke access. Running with just `--connect`
shares readiness only. Restart the current helper with both flags to enable website orders.
If discovery is blocked, open [the local page](http://127.0.0.1:8518/) directly.

Enabling orders trusts code served by the entire `https://missionboundlabs.com` origin
to start orders using this computer's subscription. Confirmation is a UI action.
The helper cannot independently verify a click or prevent trusted code from creating more orders.
The origin check limits other browser origins. It does not authenticate native programs.
The site can submit only a typed recipe and idle machine snapshot to `POST /crema-order`.
The helper reconstructs the actions and tracks the order. Each `POST /crema-step` consumes
a single-use ticket. Tickets stay in memory and expire after ten minutes, six steps, completion,
or replacement by another order. The local-only `/choose` route stays closed to the website.

Live execution requires confirmation from the local server that Codex CLI is signed in with ChatGPT.
On page load and when the idle window regains focus, the local browser asks its own server
at `POST /capabilities`. The server runs `codex login status` and returns just a boolean.
This does not use a model turn or verify remaining quota. After signing in, refocus or reload the tab.
The static site includes the browser client. Only the helper runs the CLI.
The local server sends the simulated order, machine state and offered actions through that CLI.
Each choice uses one subscription turn, up to six per handoff in the UI. Waiting for heat or coffee
uses none. Taking over cannot undo usage for an outstanding request. A new handoff starts a new limit.
Errors return control to the human. There is no silent fallback or API key field.

## What this shows, and what it does not

The same action can be available, disappear and return. During a pour the action list is empty.
A driver can propose one exposed action at a time. The machine checks again at execution.
The driver never needs mesh editing, arbitrary JavaScript or access to the renderer.
The observation and command interface is implemented locally in [machine.mjs](machine.mjs).
WebMCP exposes the actions through the browser document. There is no standalone MCP server.

The browser owns simulation state. A visitor who controls that browser can change it.
The loopback server is for one trusted local operator. It can use that operator's subscription.
Do not expose it as a public model endpoint. A real appliance would enforce interlocks independently.
Quantities, timing and pressure are illustrative.

The fixed housing comes from [crema.sculta](crema.sculta). Its exported GLB is included.
The optional rebuild command is in the source header. [scene.mjs](scene.mjs) adds the moving parts
and renders the scene with Three.js.
