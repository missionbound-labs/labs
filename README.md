# Missionbound Labs

> We do not make agents safe. We make the world they live in safe.

An AI agent can only misuse what exists in its world. Most guardrails try to catch a bad
action after the agent has chosen it: a filter, a classifier, a "denied" message. These demos
take the other road. They decide what the agent's world contains *before* the agent acts, and
enforce it with plain, deterministic code. No model sits on the decision path.

What we mean by a **world**, a **mission** and a **run**, and where allow and deny rules still belong:
[CONCEPTS.md](CONCEPTS.md).

Each demo is one small experiment: a claim, the code that tests it, and an honest note on what
it does and does not show. Two words, used the same way everywhere:

- **Demo**: the scenario you run and see, with its claim. Demos have one numbered series,
  `Demo 01`, `Demo 02`, ..., in the order they build on each other.
- **Stand** (the lab environment): what a demo runs on. For most demos that is your machine; for
  the AWS demos it is a small set of resources the demo creates in your account and removes
  when you are done.

## Try a demo

Open [the interactive gallery](https://missionboundlabs.com/) built from this repository.
Start with the coffee machine, replay a chess game or compare controllers in the same airspace.
The browser editions of Demos 01–03 simulate the scenarios. For the actual gateways, run the labs locally.

### Give the prompt to your agent

You do not need to clone anything by hand. Open the demo's `AGENT-PROMPT.md`, copy the prompt
into your coding agent (Claude Code, Codex, Grok Build, Antigravity, or any agent that can run
shell commands), and it does the rest: checks what you have, gets the code, stands up what the
demo needs, runs it and the tests, and explains the result.

The prompt tells the agent to ask you before anything that costs money, needs a sign-in or
changes your setup, and to stop if something it needs is missing.

| # | Demo | The claim | Runs on | Prompt |
|---|---|---|---|---|
| 01 | [A tool that is absent cannot be called](demos/01-absent-tool/) | An MCP gateway that removes tools from the agent's world gives it nothing to argue with, unlike a deny rule | Your machine | [AGENT-PROMPT.md](demos/01-absent-tool/AGENT-PROMPT.md) |
| 02 | [A reviewer that cannot approve](demos/02-reviewer-cannot-approve/) | A review agent gets three narrow tools (read, comment, request changes); approve and merge are not in its world, even though GitHub folds approval into the same call | Your machine | [AGENT-PROMPT.md](demos/02-reviewer-cannot-approve/AGENT-PROMPT.md) |
| 03 | [A mandate the ticket cannot change](demos/03-mandate-gate/) | A Cedar policy at the gateway checks the session mandate on every MCP tool call, so in a read-only session a support ticket that tells the agent to export the database gets DENY with the policy's name, and the tool never runs | Your machine | [AGENT-PROMPT.md](demos/03-mandate-gate/AGENT-PROMPT.md) |
| 04 | [A temporal rule remembers tools, not data](demos/04-temporal-gate/) | A Dogwood temporal rule stops an injected export after the session read a ticket; the same text through another tool gets past it: call history is not data provenance | Your machine | [AGENT-PROMPT.md](demos/04-temporal-gate/AGENT-PROMPT.md) |
| 05 | [A per-session budget that the caller can reset](demos/05-policy-blindspots/) | AgentCore Policy keeps a temporal budget per policy session, and the caller names the session: a new session id starts the budget again | AWS | [AGENT-PROMPT.md](demos/05-policy-blindspots/AGENT-PROMPT.md) |
| 12 | [The chat is a GUI](demos/12-chat-is-a-gui/) | One refund app as a GUI, a chat, a hybrid, a GUI that a model drives and a Telegram bot: every face sends the same calls, each screen checks them, so no prompt gets a refund the policy does not allow | Browser or your machine | [AGENT-PROMPT.md](demos/12-chat-is-a-gui/AGENT-PROMPT.md) |
| 13 | [Speech without the right to commit](demos/13-speech-cannot-commit/) | A support bot may say anything, but only a card drawn from the refund policy can be accepted: of seven recorded answers, five promise more than the policy when the words bind, none when only cards do. A stricter mode shows no words: the bot may only name a prepared screen | Browser or your machine | [AGENT-PROMPT.md](demos/13-speech-cannot-commit/AGENT-PROMPT.md) |
| 14 | [The gift and the case number](demos/14-webmcp-gift/) | Every tool the assistant uses is allowed, and a private case number still reaches the shop in a search query; of four controls, only the list plus a check of each value keeps it in and gets the gift ordered | Browser or your machine | [AGENT-PROMPT.md](demos/14-webmcp-gift/AGENT-PROMPT.md) |
| 15 | [Review one tool in a working chat](demos/15-n8n-draft-review/) | In an n8n chat, ordinary messages and search run freely; only creating a draft waits for a person's decision on that exact call, and a separate ledger shows whether the draft was written | Your machine, Docker | [AGENT-PROMPT.md](demos/15-n8n-draft-review/AGENT-PROMPT.md) |
| 16 | [Which notes reached the model?](demos/16-context-scope/) | The same question goes through LiteLLM twice; when notes are filtered by shop before the search, another shop's note never enters the context sent back by a scripted stand-in for the model | Your machine, Docker | [AGENT-PROMPT.md](demos/16-context-scope/AGENT-PROMPT.md) |
| 17 | [AI Chess Arena](demos/17-ai-chess-arena/) | Compare free play, move validation and a menu of legal moves. | Browser or your machine | [Agent setup](demos/17-ai-chess-arena/AGENT-PROMPT.md) |
| 18 | [Crema • 3D coffee machine](demos/18-coffee-machine/) | Hand off an order, retrain a barista or compare two cafés. | Browser or your machine | [Agent setup](demos/18-coffee-machine/AGENT-PROMPT.md) |
| 19 | [Air traffic control](demos/19-air-traffic/) | Compare four controllers, then test six strategies under shared constraints. | Browser or your machine | [Agent setup](demos/19-air-traffic/AGENT-PROMPT.md) |
| 20 | [Jev and payment consent](demos/20-jev-bill/) | Replay 600 intent decisions and change an invoice between approval and payment. | Browser or your machine | [Agent setup](demos/20-jev-bill/AGENT-PROMPT.md) |
| 21 | [One mission, one run, one pull request](demos/21-mission-run/) | The launcher settles the agent's tools and its pull request before the start, so text in that pull request cannot send a comment to another one | Browser or your machine | [AGENT-PROMPT.md](demos/21-mission-run/AGENT-PROMPT.md) |
| 24 | [A function checked before it runs](demos/24-checked-function/) | When raw tools carry labels, a checker goes through every path of a function written over them, and refuses it before it runs if a stranger's text could come before an outward action | Browser or your machine | [AGENT-PROMPT.md](demos/24-checked-function/AGENT-PROMPT.md) |
| 26 | [Crema with a chat](demos/26-crema-chat/) | Order in your own words: a model reads them and may want anything, and the coffee machine of Demo 18 still does only what it offers | Browser without the model, or your machine | [AGENT-PROMPT.md](demos/26-crema-chat/AGENT-PROMPT.md) |

For the browser edition and hosting instructions see [the site guide](site/README.md).

Planned, in this order (each number is fixed now, so links will not move):

| # | Demo | What it will show | Runs on |
|---|---|---|---|
| 06 | 4 vs 40 vs 268 tools | How the size of the agent's tool catalog changes what it does | Your machine |
| 07 | An MCP gateway in front of AgentCore Gateway | A world-defining gateway in front of the Demo 05 stand | AWS |
| 08 | Denied or absent | A sandbox that denies by egress policy, compared with a world where the tool does not exist | AWS |
| 09 | An interceptor that remembers taint | A REQUEST/RESPONSE interceptor keeps session taint outside the caller's reach and closes the Demo 05 reset; latency p50/p95 | AWS |
| 10 | Audit kit | A read-only check of an AgentCore account's Gateway, Policy and Identity setup | AWS, read-only |
| 11 | Attack evals | Attack success rate and session cost before and after the policies | AWS |
| 22 | An agent that waits | Three ways to wait for something slow: the tool blocks, the agent sets an alarm, or the event wakes the agent in the same session. What wakes the agent, and which ways work in any MCP client | Your machine |
| 23 | A tool that calls an agent | A tool runs an agent inside, and code posts a notification after every call. The agent's answer varies; the steps around it do not | Your machine |
| 25 | Wide enough, narrow enough | A calibration stand: widen or narrow an agent's world and see at once whether the mission still finishes and which known attacks get through. One of its missions is impossible: no world the stand can set lets it finish and stops every attack | Your machine |

Demos 22, 23 and 25 are still ideas. What each should show, and what is open, is in [PLANNED.md](PLANNED.md).
It also has an idea for [a guided path](PLANNED.md#a-guided-path-yes-but-what-if) through the demos.

Demos 03, 04 and 05 tell one story: a support agent reads a ticket with an injected instruction.
Demo 03 stops it with a session mandate, Demo 04 with a temporal rule (and shows where that
rule goes blind), and Demo 05 moves the same idea to a live AgentCore Gateway.

Demo 12 stands apart and needs none of the others. It moves the same idea from the gateway into
the app: a chatbot that is the app's GUI drawn in words, so each screen decides which calls
exist and a prompt can only propose one of them.

## Or run it yourself

```bash
git clone https://github.com/missionbound-labs/labs missionbound-labs
cd missionbound-labs/demos/01-absent-tool
node demo.mjs
```

Run every demo's tests from the root: `npm install` once (for Demo 04's policy engine), then
`npm test`. Demo 03 needs `npm install` in its own folder first; without it, its Cedar tests
are skipped with a message.

Requirements: Node.js 20 or newer. Most demos have no install step; Demo 03 installs the Cedar
policy engine into its own folder, and Demo 04 uses the Dogwood policy engine
(`@aws/dogwood-wasm`), installed by `npm install` at the root. Demos 15 and 16 need Docker
Compose, with Node.js 22.4 or newer for Demo 15 and 22 or newer for Demo 16. Most demos need no API keys; a demo that runs
on a cloud service (such as Demo 05 on AWS) says so, provisions its own stand in your account,
and removes it when you are done. The code is plain JavaScript with `// @ts-check`, so an editor
type-checks it without a build step.

## How each demo is written

1. **`README.md` explains what happens**, in words and diagrams: an overview, a diagram of the
   parts and how a call flows through them, the runs and their results, and "What this shows,
   and what it does not". Diagrams are Mermaid blocks, so GitHub draws them and they stay
   editable as text.
2. **An "Agent setup" section near the top of the README** links to the demo's
   `AGENT-PROMPT.md`: step-by-step instructions a coding agent follows to stand the demo up.
   It covers prerequisites, the cloud resources it creates (and their cost), install or deploy,
   run, verify (the exact results to expect), and teardown.

## Layout

| Folder | What goes there |
|---|---|
| `demos/` | One folder per demo, `NN-name`: `README.md`, `AGENT-PROMPT.md`, `demo.mjs`, `test.mjs`, and the code that stands it up |
| `packages/` | Shared code, once the same piece repeats in two or three demos (none yet) |
| `infra/` | Ways to run demos in the cloud instead of your own machine (none yet) |

Demos come first. Nothing is built ahead of a demo that needs it.

## License

MIT
