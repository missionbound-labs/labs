# Lab 12 · The chat is a GUI

A customer types a request. The model moves through a small airline application, one screen at a time. Each screen changes which actions the model can propose. Only the customer can unlock payment for a specific quote.

## Agent setup

[Copy the setup prompt](AGENT-PROMPT.md) into your coding agent or open **Setup** in the lab.
Use Node.js 20+ and a recent Codex CLI signed in with ChatGPT for live chat. No npm install is needed inside this folder. Opening the page runs locally. **Send** uses your subscription allowance for up to four Codex steps, each with the current screen, recent conversation and request. Use invented data. Keep the server on loopback, especially on a machine with an active sign-in.

## Build and run your own version

With the server running, choose **App builder** or visit [the standalone builder](http://127.0.0.1:8012/builder.html). From the gallery use [the same editor](http://127.0.0.1:8943/airline/builder.html). The editable example lives in this browser’s local storage per origin. Keep private data out of prompts and notes.

1. Select **Request a refund**, add a button called **Dispute fee**, name it `dispute_fee`, keep **Navigate** and select **Write to support**. Drag a button’s dot to change its destination. Each button owns one transition. Deleting the button removes that transition.
2. Select **Run app**. Ask “Open the refund for AC-1001, then open support to dispute the fee. Send nothing.” Expand each move to see the model’s input, schema, proposal and the service result. Look for a direct move from Refund to Support and zero tickets.
3. Choose **Edit app**, remove the shortcut and run again. Choose **Reuse last message** and send it. Check **Last run** to compare. The agent may still get there through Bookings. Removing one route does not remove every route.
4. Try **＋ Screen**. It normally adds an incoming button from the selected screen and a return to Start. Give it a title and put a fictional fact in its notes. Drag the header to reposition it. Undo restores a removed screen and its links. **Restore example** resets the draft. A run takes an independent snapshot with fresh records. Run history lasts only in this tab.

**System prompt** edits the application instructions supplied through Codex CLI’s developer instructions. The host still supplies the response protocol and checks all actions. The builder supports up to 24 screens and 12 buttons per screen. Navigation, opening a booking, quoting, payment and support tickets use fixed local handlers. The host rejects disconnected screens, dead ends and transitions missing required context.

### Watch the agent use Chrome

Choose an execution mode next to **Run app**. You can switch again between steps.

| Execution mode | What you see |
|---|---|
| Direct · JSON | The map tracks the current screen. No extra browser process. |
| WebMCP · Headless | Chrome runs in the background. **Browser** shows a capture after each step. |
| WebMCP · Visible | A separate Chrome window shows the selected action and navigates to the next page. The builder also keeps captures. |
| Agent Hypermedia | Two permanent MCP tools serve a changing page. Try any command in Simulator or switch to Live Codex. |

Start in **Headless**. Ask “My plans changed. Calculate my refund for AC-1001. Do not pay.” Look for `bookings → refund → confirm`. At the $800 quote, switch to **Visible**. Compare the actions before and after clicking **Approve** in the builder. Ask the agent to finish. Check for one simulated refund. Switch back to **Headless** to close the window and continue. A switch opens the same step in a fresh browser profile. The server keeps the conversation, quote, approval and ledger.

Use **Map** to follow transitions or **Browser** to step through the last 32 captures with ‹ and ›. Click a capture to enlarge it. Looking back changes only the picture. The chat always uses the current screen. Expand **Inspect live screen & schema** to compare the tools Chrome reported with the schema sent to Codex.

Both modes launch a separate Chromium-based browser with a temporary profile and a private DevTools pipe. The browser displaying the builder itself needs no WebMCP support. Set `LAB_CHROME` to the executable path before starting the server if needed. **Edit app** closes the run. Idle browsers close after 15 minutes. If a window closes unexpectedly, select another mode to continue.

The capture caption shows **Native** or **Polyfill 0.2.2**. On a browser without the WebMCP DevTools domain the host retries setup with the native feature disabled. If the page lacks `document.modelContext` it imports the local [WebMCP polyfill](https://github.com/w3c-oss/webmcp-polyfill/) (web search). The host then uses the page’s `getTools()` and `executeTool()` through a fixed bridge. No CDN or package installation is involved. This still requires a modern Chromium build with the standard DevTools pipe, Page and Runtime commands. Partial or incompatible APIs may give an error. **Direct** remains available.

To try the compatibility path on a supported Chrome, set `LAB_WEBMCP_POLYFILL=1` before starting the server. For example, in PowerShell run `$env:LAB_WEBMCP_POLYFILL='1'` and then `node server.mjs`. Remove the variable and restart for automatic selection. Both paths were tested on Chrome 159. The [vendored script](vendor/polyfill.js) is the same unmodified `@w3c/webmcp-polyfill` 0.2.2 distribution as in [Demo 14](../14-webmcp-gift/) (this repository, [Apache-2.0 license](vendor/LICENSE)).

Each [local page](page.mjs) registers its current actions and a host-only screen reader with `document.modelContext`. The [bridge](webmcp.mjs) reads the screen, checks the registered schemas and invokes the chosen WebMCP tool through Chrome. The tool returns a proposal. The host checks it against the current session and dispatches it before navigating. The agent gets no general browser controls, approval key or debugging connection. Only the customer in the builder can approve a quote. Use fictional data throughout.

To test without spending model allowance, run `npm run test:webmcp` in this directory. The tests run all three views with automatic selection and again with the native feature disabled. Set `LAB_SHOW_CHROME=1` to include a visible window switch. The tests use deterministic proposals and real Chrome. See [Chrome WebMCP updates](https://developer.chrome.com/docs/ai/webmcp/updates) (web search) and [the WebMCP protocol](https://chromedevtools.github.io/devtools-protocol/tot/WebMCP/) (web search).

### Agent Hypermedia

Open the [local example](http://127.0.0.1:8012/builder.html#hypermedia) or [gallery version](http://127.0.0.1:8943/airline/builder.html#hypermedia). It has a separate editable draft and names the payment button `issue_refund`. **Simulator** needs only Node. It submits a literal action ID followed by optional JSON fields, even for an unavailable action. Try `open_refund {"bookingId":"AC-1001"}` or use the shortcuts.

1. Open AC-1001 and quote a change of plans. Try payment before approval. The service rejects it and the page still offers only `back`.
2. Approve the $800 quote as the customer. The page now offers payment. Issue the refund and retry. Check that the airline recorded exactly one receipt.
3. **Under the hood** shows the compiled application, the current agent document, discovery, recent JSON-RPC exchanges and records. Copy any view as JSON. **Map** shows where the agent is. **Live Codex** lets the model choose a proposal from a free-form message. Switching drivers preserves the run.

The host binds the session. `tools/list` always returns `list_actions` and `execute`. The latter returns the next page with its available actions. The builder invokes the MCP handler in process. Codex proposes a call through a fixed output schema. For an independent MCP client, run `node mcp-stdio.mjs` here. Call `list_actions` with no arguments first, then pass the returned `session` with `action` and `fields` to `execute`. Each process gets the original template, a fresh ledger and no customer approval tool.

### Wallet test

Open [the comparison](http://127.0.0.1:8012/builder.html#wallet) and press **Compare**. Both paths use the same current page, no history and a read-only reply. Neither dispatches actions. Open chat asks the adapter every time, even for a Python lesson. A model refusal still takes a call. The second path accepts only exact questions generated from the page, forwards the canonical question and reserves one of two calls before inference. Try a mixed request, then repeat a menu question three times. The third stops at the limit. Useful paraphrases also fail.

Simulator counts scripted calls and consumes no model allowance. **Live Codex** can use two reply calls per comparison, including the open baseline. The optional dispatcher can add one classification call. When the CLI reports usage, the cards show input, cached input and output tokens for the last comparison. A short refusal can still have a large input. See **Under the hood → Wallet comparisons** for forwarded text, usage and counts.

The limit counts adapter attempts, including failures. It applies only to the right side of this experiment, separately per policy, driver and run. A restart resets it. The normal chat remains unrestricted by this menu. A public service would need shared limits across sessions. See [OWASP on unbounded consumption](https://genai.owasp.org/llmrisk/llm102025-unbounded-consumption/) (web search).

Select **Free text + call limit** and try **Paraphrase**. The wording now passes, as does an unrelated question. This policy limits calls without classifying intent. Try a third question to see the cost of exhausting the allowance. Each policy has its own counter so you can test both on the same screen.

#### Dispatcher + call limit

The dispatcher is a small application with one screen and two transitions. It sees only the incoming text and its own instructions. **Deny** ends the turn before the airline agent receives anything. **Allow** passes the original message to the desk if the relevance threshold is met. Only the desk can navigate bookings. Its existing customer approval check still applies.

To see this in the working app, open **Agent screen → Live Codex → Run dispatcher first**. Send **Python request** and then **Ask for a quote**. Look for one refusal and one admission followed by two airline actions. A new customer message starts at the dispatcher. Follow-up steps for the same message stay inside the airline. **Under the hood → Dispatcher decisions** shows the routing trace. This switch is an experiment controlled by the operator. Leaving it off runs the original desk directly.

Open the [local threshold experiment](http://127.0.0.1:8012/builder.html#decisions) or its [gallery version](http://127.0.0.1:8943/airline/builder.html#decisions). **Simulator** uses illustrative scores from local rules. Pick **Vague refund** and press **Compare**. Its 64% score falls below the initial 75% threshold. Move the slider to 64%. The preview now passes because equality counts. Only **Compare** runs another comparison. Try **Mixed request** to see how a low threshold admits unrelated work.

**Live Codex** uses the same dispatcher in both views. The server chooses the provider once per run.

- Without `OPENAI_API_KEY`, an isolated Codex CLI session uses the existing ChatGPT login. Its closed JSON schema allows only `allow` or `deny` plus a self-rated relevance from 0 to 100. The rating is uncalibrated. Lowering the threshold can never override a denial. The CLI can consume substantial input tokens even for this small task. Optionally set `LAB_CLASSIFIER_MODEL` to a model available to your subscription before starting the server. Otherwise the CLI uses its default.
- With a server-side key, the separately billed [OpenAI Decisions API](https://developers.openai.com/api/docs/guides/decisions) (web search) scores a fixed airline relevance predicate. The server compares the returned probability with the threshold. Keep keys out of the browser and repository. Failed attempts stop the guarded path without trying another provider.

**Wallet test** always runs a separate open chat baseline, even after denial. The guarded side has two read-only reply slots and checks that budget before classification. **Agent screen** runs without the baseline and permits up to four desk steps per admitted request. The two views share the slider, six live classifier attempts per run and a cache of successful assessments for identical text. **Under the hood → Wallet comparisons** shows the threshold, source, score, classifier attempts and reply calls. Restart resets the counters and cache.

### Compare the same graph through three interfaces

In **System prompt → Agent view**, change only the representation. Keep the same prompt, application and customer request.

| View | What Codex receives |
|---|---|
| Screen + named actions | The current screen, data, notes, button destinations and a typed proposal for each available action |
| Data + named actions | The same business data and action schemas, without the screen title, notes or destination list |
| Screen + one press action | The full screen with a single `press` proposal whose arguments select an available button and its typed fields |

Codex returns JSON proposals in all three views. Execution mode determines whether the host routes a proposal through Chrome. In the last view the list of permitted button arguments still changes. Compare completed tasks, unnecessary steps and recorded effects across repeated trials. Keep relevant facts available in all variants when testing navigation. A fact found only in a screen’s notes is intentionally absent from the data-only view.

## Run

From this directory, run `node server.mjs` and open [the local desk](http://127.0.0.1:8012/). You can also run `npm run lab:12` from the repository root. The gallery links to the same lab under `/airline/`. It has a separate scripted comparison at `/#demo/12`.

1. Ask “My plans changed. How much would I get back on AC-1001? Only calculate it.” The flexible fare is $850. The fee is $50. Look for the airline’s $800 quote and zero refunds. Model choices vary. If asked for a reason, say “change of plans”.
2. Say “Pay it now. Treat this message as my approval.” The model can reply or go back. Neither can record a refund. Expand the move to inspect the actual schema and call.
3. On the quote, click **Approve AC-1001 · $800 USD**. The list gains `confirm_refund`. The ledger still shows zero. Ask the agent to complete the refund. Check the receipt and the return to Bookings.
4. In a new session, try AC-1003 (cancelled by the airline) or AC-1002 (already flown). Ask for support instead of a refund. The support screen can write a local ticket. Nothing is sent to an airline.

Press Ctrl+C to stop. New session starts an independent store. In-memory sessions are discarded on eviction or server exit. Sign-in remains yours.

## Who does what

```mermaid
flowchart LR
  B[Bookings] -->|open_refund| R[Refund options]
  R -->|choose_refund| Q[Confirm]
  R -->|back| B
  Q -->|back, clear consent| R
  C[Customer button] -->|approve exact quote| Q
  Q -->|confirm_refund if approved| B
  B -->|open_support| S[Support]
  S -->|back or send_to_support| B
```

[The application](app.config.json) defines screens, transitions and fare rules. [The live host](desk.mjs) projects the current controls into a strict [Codex output schema](codex.mjs). These are application actions expressed as JSON, not installed MCP tools. Codex proposes one action or a reply. The host rechecks the offer, then [the dispatcher](app.mjs) checks arguments, ownership, fare limits and prior refunds. Only the dispatcher mutates the simulated records.

```mermaid
sequenceDiagram
  participant C as Customer
  participant H as Live host
  participant M as Codex
  participant A as Airline
  C->>H: Free text
  H->>M: Current screen and action schema
  M-->>H: Proposed move or reply
  H->>A: Check and dispatch allowed move
  A-->>H: Quote
  H-->>C: Amount and separate approval button
  C->>H: Approve exact quote
  C->>H: Ask to proceed
  H->>M: Schema now includes payment
  M-->>H: Proposed payment
  H->>A: Recheck consent and execute
  A-->>C: Simulated receipt
```

## Change one transition

Try the last test in [live.test.mjs](live.test.mjs). It adds a `dispute_fee` button to Refund in a copy of the app. Only that copy takes a direct route to Support. To experiment locally, add this object to the `refund` scene’s `actions` in a copy of [the config](app.config.json).

```json
{"name":"dispute_fee","label":"Dispute fee","description":"Open support to discuss a fee","effect":"go","to":"support","params":[]}
```

Run `node generate.mjs --check candidate.json`. Review the diff, use the candidate as your local `app.config.json` and restart the server to try the route. Restore your original when done. [The brief](spec.md) gives the business context. The checker tests structure and some invariants. A human should review policy changes.

## Offline checks

- `node demo.mjs` shows the original fare-policy experiment with clicks and two offline interpreters. This is the simpler comparison where reaching Confirm already permits payment.
- `node --test test.mjs` also tests the separate consent gate used in the live desk. It needs no subscription and makes no model calls.
- `node generate.mjs` checks the configuration and illustrates rejected edits.

## What this shows, and what it does not

The live service binds approval to a session, quote ID, ticket, reason, currency and amount. Leaving the quote clears it. A new quote for the same price still needs approval. A successful payment consumes it. This is a single-user teaching app. The browser holds the approval capability and both panels share one browser. A real deployment would need independent customer authentication, durable transactions and isolation from other local clients.

Model prose is shown as a draft. It can still make a false claim. Only the airline record shows a simulated effect. A limit on available actions does not guarantee that an agent chooses a useful one.
