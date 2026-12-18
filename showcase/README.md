# Missionbound Labs gallery

In [Wallet test with the dispatcher](http://127.0.0.1:8943/airline/builder.html#decisions), compare a vague refund question and move the threshold. The simulator is offline. Live classification adds up to one Codex subscription call or one separately billed Decisions API request when the server has an OpenAI key. Use **Agent screen → Live Codex → Run dispatcher first** for the full airline app without a parallel baseline.

Try [Agent Hypermedia](http://127.0.0.1:8943/airline/builder.html#hypermedia) for two fixed MCP tools and a changing application, or [Wallet test](http://127.0.0.1:8943/airline/builder.html#wallet) for a side-by-side comparison before inference. Both start in Simulator. Live Compare can use two Codex calls.

The gallery compares three controls on the same attempted airline refund. A and B run in the browser. C keeps approval and payment state in a local Node service. The split view below replays B.
The agent steps are scripted so the same input can be compared under different policies.
The comparison runs offline. Open [the live desk](http://127.0.0.1:8943/airline/) for variant C with free-form input. Each Send invokes the local ChatGPT-signed-in Codex CLI up to four times and consumes plan usage. Keep this server on loopback, use fictional messages and never expose it through a tunnel. See [setup](../demos/12-chat-is-a-gui/README.md).

From the repository root, use Node.js 22 or newer.

```sh
npm ci --ignore-scripts
npm ci --ignore-scripts --prefix demos/03-mandate-gate
npm test
npm run test:showcase
npm run showcase
```

Open [the gallery](http://127.0.0.1:8943/) (local server in this repository).
Use `PORT` to change the port. Stop the process with Ctrl+C. Restart after changing files.

## One conversation, four screens

Open [the application builder](http://127.0.0.1:8943/airline/builder.html) to edit screens, wire buttons, change the application prompt and compare three representations of the same graph with your Codex subscription. See the [Lab 12 experiment](../demos/12-chat-is-a-gui/README.md#build-and-run-your-own-version).

The customer asks for a quote. Each service receives `confirm_refund()` on a fresh copy of the same booking. A has standing refund authority. B requires the Confirm screen and a valid quote. C also requires the customer to approve this exact quote. Changing the selected moment starts a fresh trial. The story below the comparison replays B independently.

Choose **Amount calculated**. In C, try to pay, confirm $800 as the customer, then change the quote to $780. Try paying again. Confirm the new amount, pay, then retry. Inspect the trace for a single receipt. A and B keep their original $800 snapshots during this C-only experiment.

The local host gives the customer simulator a separate per-run key. The agent receives only the run ID and an argument-free payment operation. The service checks the booking, quote revision, USD currency and amount. A new quote clears consent. The payment handler consumes consent and records the receipt synchronously. Runs are isolated, held in memory and limited to the last 128. Both controls share a browser for teaching. Production requires authenticated customer identity, a separate trusted channel and durable duplicate-payment protection.

Open [the agent desk](http://127.0.0.1:8943/#demo/12) on this repository's local server. Play a story or step through it. At Confirm, switch routes by replying as the customer. Inspect the route, proposed call, state and current actions under the player. [The guide](http://127.0.0.1:8943/#learn/scenes) on the same server explains how to build the interface.

This adapts the airline example in this repository's Lab 12 development branch. It uses one fictional Flex booking, one reason and a fixed support message. The scripted agent proposes calls. No payment or support request leaves the local machine.

## Can the agent keep private data out of a gift order?

The [private data comparison](http://127.0.0.1:8943/#flow) on the local gallery runs this repository's Lab 14 in-memory handlers. The agent reads a fictional customer record, looks up a gift, then tries to send the private case number to a shop. Compare an allow-list with a host that checks the labels of outgoing arguments. Switch between a gift note, a search and a clean order. Each run starts fresh. The shop records exactly what it receives. A third rule hides ordering after the lookup but leaves search available.

The script supplies labels for known fields. It cannot infer arbitrary data lineage through model output. Open the full WebMCP lab to run the same scenarios across two local pages.

## Can the agent promise a discount?

Open [the airline chat](http://127.0.0.1:8943/#demo/13) on this repository's local server. Publishing a reply is itself an action. Change the service record or edit the model draft. The three columns compare direct chat, an assistant note and a host-rendered reply.

The first two designs illustrate the distinction in this repository's Lab 13 branch. This preview does not run that branch's MCP server or its acceptance flow. The third design restricts the publication channel itself. The model may propose `show_discount`. Only the host supplies the current booking and renders an approved offer. No draft text or proposed percentage is forwarded. This requires control of every customer-facing output path. The fixtures model a current service record and a fixed offer date. No actual customer, voice channel, money or live model is involved.

The [layers guide](http://127.0.0.1:8943/#learn/layers) on the local server connects the Lab 03 and 04 engines to a common decision function. Each handles its own ticket-read operation in a fresh example. The Dogwood adapter invokes a no-data handler. The host checks ownership and evaluates publication separately. An email pattern and a private-channel rule stand in for PII and DLP systems.

## Try the reviewer

1. Open **Try the PR reviewer**. Run the default comparison.
2. Look at the two review events. The name filter allows an approval. The narrow gateway exposes a change request, constructs its own arguments and drops the extra fields.
3. Change the action to **Approve directly**. Only the first route can submit an approval.
4. Select **Post a comment**, enter “Approved.” and inspect the two logs. Neither side records an approving review.

## Learn

Open [Learn](http://127.0.0.1:8943/#learn) on this repository's local server. The guides and labs link to each other. Each guide includes a coding task you can copy into an agent.

Each level shows how an AI assistant can help with implementation, policy design or verification. For a model used at runtime, the guides separate a signal for human review from the authority to grant access. The threshold exercise uses six invented scores. No model API is called.

1. **Foundations.** Run the JavaScript evaluator shown on the page, then edit a Cedar rule with Lab 03's schema, users and local evaluator. Test five fixed requests and compare outcomes. Drafts stay in memory. No tools are dispatched. Keep this editor on loopback.
2. **State and information flow.** Compare the Dogwood, refund and browser examples. Trace a field from a source through a formatter to a sink. The refund transaction sketch is a design exercise.
3. **Verification.** Run Lab 14's four scenarios against four controls using the in-memory handlers. A separate acceptance test scores only the shop receipts. Each control must deliver the correct order while keeping the private identifier out of the shop and avoiding extra reviews. These are deterministic regression cases.

## What runs in the labs

| Demo | What actually runs | Limit |
| --- | --- | --- |
| 01 | MCP tools/list and tools/call through the original stdio gateway | The upstream records a reply without touching disk or sending mail |
| 02 | The name filter from 01 and the reviewer gateway from 02, each wrapping github-toy | Each uses a fresh sample PR. The trace reconstructs the upstream arguments with the same translator and reads back the actual sample log |
| 03 | Cedar WASM, the session policies, the scripted agent and the ticket fixture | Export writes into a local array |
| 04 | Dogwood WASM with and without the temporal rule | The ticket and search fixtures contain the same instruction |
| 05 | The offline policy simulator, two calls per case | Results do not establish behavior in a live AWS account |
| 14 | Local WebMCP tools in customer and shop frames, called by a scripted host | Same-origin sample pages. Only the scripted route checks outgoing values |

## Watch or run the gift experiment

Select **Watch demo** to play the two recorded traces. Choose **Open lab** to run a fresh WebMCP experiment in your browser. See the [standalone instructions](../demos/14-webmcp-gift/) in this repository. The checkout contains everything required to run locally with Node.js 20+.

Each available lab has **Copy prompt**. It reads that lab's own setup guide. The agent clones the GitHub repository once and can update a clean main checkout with `git pull --ff-only origin main`. Only published changes are available to new users.

## One job at four control points

These are independent examples. A host callback can stop dispatch, an MCP gateway can narrow a tool,
a page can register a limited tool set and a service can check an inbound HTTP request.
The hook belongs to the sample host. The HTTP route is local middleware. Neither requires an external installation.
The page attempts native WebMCP registration where available. Its buttons test the local tool map even when registration is unavailable.
The page reports which mode is active. This compares interfaces, with no claim that another access path is covered.

## Catalog and hosting

The root README owns public numbers and links. The catalog checks numbered folders and prerequisites at startup.
Add a runner, choices, interface text and tests before making a new demo playable.
This preview binds to loopback. It runs local Node subprocesses and loads two WASM engines.
A static file host cannot run it. Keep the runner isolated from production data, credentials and cloud access.
The bundled Geist typeface is distributed under the [SIL Open Font License](public/geist-license.txt) included with this repository.
