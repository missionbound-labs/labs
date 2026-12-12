# Missionbound Labs

> We do not make agents safe. We make the world they live in safe.

An AI agent can only misuse what exists in its world. Most guardrails try to catch a bad
action after the agent has chosen it: a filter, a classifier, a "denied" message. These labs
take the other road. They decide what the agent's world contains *before* the agent acts, and
enforce it with plain, deterministic code. No model sits on the decision path.

Each lab is one small experiment: a claim, the code that tests it, and an honest note on what
it does and does not show.

## Try a lab: give the prompt to your agent

You do not need to clone anything by hand. Open the lab's `AGENT-PROMPT.md`, copy the prompt
into your coding agent (Claude Code, Codex, Grok Build, Antigravity, or any agent that can run
shell commands), and it does the rest: checks what you have, gets the code, runs the demo and
the tests, and explains the result.

The prompt tells the agent to ask you before anything that costs money, needs a sign-in or
changes your setup, and to stop if something it needs is missing.

| # | Lab | The claim | Prompt |
|---|---|---|---|
| 01 | [A tool that is absent cannot be called](labs/01-absent-tool/) | An MCP gateway that removes tools from the agent's world gives it nothing to argue with, unlike a deny rule | [AGENT-PROMPT.md](labs/01-absent-tool/AGENT-PROMPT.md) |
| 02 | [A reviewer that cannot approve](labs/02-reviewer-cannot-approve/) | A review agent gets three narrow tools (read, comment, request changes); approve and merge are not in its world, even though GitHub folds approval into the same call | [AGENT-PROMPT.md](labs/02-reviewer-cannot-approve/AGENT-PROMPT.md) |
| 04 | [A mandate the ticket cannot change](labs/04-mandate-gate/) | A Cedar policy at the gateway checks the session mandate on every MCP tool call, so in a read-only session a support ticket that tells the agent to export the database gets DENY with the policy's name, and the tool never runs | [AGENT-PROMPT.md](labs/04-mandate-gate/AGENT-PROMPT.md) |
| 05 | [A per-session budget that the caller can reset](labs/05-policy-blindspots/) | AgentCore Policy keeps a temporal budget per policy session, and the caller names the session: a new session id starts the budget again. Runs on a stand in your own AWS account | [AGENT-PROMPT.md](labs/05-policy-blindspots/AGENT-PROMPT.md) |

### AgentCore series

Labs on Amazon Bedrock AgentCore Gateway and Policy, in [`agentcore/`](agentcore/).

| # | Lab | The claim | Prompt |
|---|---|---|---|
| A01 | [A temporal rule remembers tools, not data](agentcore/01-temporal-gate/) | A Dogwood temporal rule stops an injected export after the session read a ticket; the same text through another tool gets past it: call history is not data provenance | [AGENT-PROMPT.md](agentcore/01-temporal-gate/AGENT-PROMPT.md) |

## Or run it yourself

```bash
git clone https://github.com/missionbound-labs/labs missionbound-labs
cd missionbound-labs/labs/01-absent-tool
node demo.mjs
```

Run every lab's tests from the root: `npm install` once (for the AgentCore labs), then
`npm test`. Lab 04 needs `npm install` in its own folder first; without it, its Cedar tests are
skipped with a message.

Requirements: Node.js 20 or newer. Most labs have no install step; Lab 04 installs the Cedar
policy engine into its own folder, and the AgentCore labs use the Dogwood policy engine
(`@aws/dogwood-wasm`), installed by `npm install` at the root. Most labs need no API keys; a lab
that runs on a cloud service (such as Lab 05 on AWS) says so, provisions its own stand in your
account, and removes it when you are done. The labs are plain
JavaScript with `// @ts-check`, so an editor type-checks them without a build step.

## Layout

| Folder | What goes there |
|---|---|
| `labs/` | One folder per lab: `README.md`, `AGENT-PROMPT.md`, `demo.mjs`, `test.mjs` |
| `agentcore/` | The AgentCore series, same layout per lab |
| `packages/` | Shared code, once the same piece repeats in two or three labs (none yet) |
| `infra/` | Ways to run labs in the cloud instead of your own machine (none yet) |

Labs come first. Nothing is built ahead of a lab that needs it.

## License

MIT
