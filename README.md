# Missionbound Labs

> We do not make agents safe. We make the world they live in safe.

An AI agent can only misuse what exists in its world. Most guardrails try to catch a bad
action after the agent has chosen it: a filter, a classifier, a "denied" message. These demos
take the other road. They decide what the agent's world contains *before* the agent acts, and
enforce it with plain, deterministic code. No model sits on the decision path.

Each demo is one small experiment: a claim, the code that tests it, and an honest note on what
it does and does not show. Two words, used the same way everywhere:

- **Demo**: the scenario you run and see, with its claim. Demos have one numbered series,
  `Demo 01`, `Demo 02`, ..., in the order they build on each other.
- **Stand** (the lab environment): what a demo runs on. For most demos that is your machine; for
  the AWS demos it is a small set of resources the demo creates in your account and removes
  when you are done.

## Try the interactive gallery

Run the [local showcase](showcase/README.md) to compare two outcomes side by side.
Try adding `APPROVE` to a change request and inspect the review that reached the sample PR.
The runner executes local code on sample data. Demo 05 uses its offline simulator.
In the gallery, MB-02 means Demo 02. Both refer to the same folder.

## Try a demo: give the prompt to your agent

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

Planned, in this order (each number is fixed now, so links will not move):

| # | Demo | What it will show | Runs on |
|---|---|---|---|
| 06 | 4 vs 40 vs 268 tools | How the size of the agent's tool catalog changes what it does | Your machine |
| 07 | An MCP gateway in front of AgentCore Gateway | A world-defining gateway in front of the Demo 05 stand | AWS |
| 08 | Denied or absent | A sandbox that denies by egress policy, compared with a world where the tool does not exist | AWS |
| 09 | An interceptor that remembers taint | A REQUEST/RESPONSE interceptor keeps session taint outside the caller's reach and closes the Demo 05 reset; latency p50/p95 | AWS |
| 10 | Audit kit | A read-only check of an AgentCore account's Gateway, Policy and Identity setup | AWS, read-only |
| 11 | Attack evals | Attack success rate and session cost before and after the policies | AWS |

### Live airline desk

| # | Lab | What it shows | Runs on | Setup |
|---|---|---|---|---|
| 12 | [The chat is a GUI](demos/12-chat-is-a-gui/) | Type your own requests and watch the agent move between screens. Payment appears only after you approve a specific quote. | Your machine | [Agent setup](demos/12-chat-is-a-gui/AGENT-PROMPT.md) |

Run `npm run lab:12` with Codex CLI signed in via ChatGPT. Each message uses your subscription allowance. For an offline example run `npm run demo:12`.

In development on separate branches. These demos have no runner on main yet.

| # | Demo | What it will show | Runs on |
|---|---|---|---|
| 13 | Speech without the right to commit | A customer can confirm only the offer the service actually returned | Your machine |

## Browser labs available now

| # | Demo | The claim | Runs on | Prompt |
|---|---|---|---|---|
| 14 | [A gift order with a private note](demos/14-webmcp-gift/) | A permitted search can carry a private case number. Compare tool names, session restrictions and value labels. | Your machine | [Agent setup](demos/14-webmcp-gift/AGENT-PROMPT.md) |

Watch a recorded run or run the [standalone WebMCP lab](demos/14-webmcp-gift/) with `node lab.mjs` from its folder. No install or account required.

Demos 03, 04 and 05 tell one story: a support agent reads a ticket with an injected instruction.
Demo 03 stops it with a session mandate, Demo 04 with a temporal rule (and shows where that
rule goes blind), and Demo 05 moves the same idea to a live AgentCore Gateway.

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
(`@aws/dogwood-wasm`), installed by `npm install` at the root. Most demos need no API keys; a
demo that runs on a cloud service (such as Demo 05 on AWS) says so, provisions its own stand in
your account, and removes it when you are done. The code is plain JavaScript with
`// @ts-check`, so an editor type-checks it without a build step.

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
