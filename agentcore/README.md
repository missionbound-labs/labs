# AgentCore series

Five labs on governing what an agent may do on
[Amazon Bedrock AgentCore](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/what-is-bedrock-agentcore.html),
built around one story: a support or DevOps agent reads an untrusted ticket and tries something
dangerous. Each lab keeps the story and adds one layer, from local Cedar to auditing someone
else's agent.

Same rules as the rest of the repository: a claim, runnable code, tests, and an honest section
on what the lab does not show. No model on the decision path. Region for the AWS labs:
`us-east-1`.

| # | Lab | The claim | Runs on | Prompt |
|---|---|---|---|---|
| 01 | [The mandate gate](01-mandate-gate/) | A session mandate stops the injected export in Cedar; a Dogwood temporal rule stops it even under a broader mandate, but history is per client-set session id and is not data provenance | Your machine | [AGENT-PROMPT.md](01-mandate-gate/AGENT-PROMPT.md) |
| 02 | Policy blind spots on a live Gateway | *Planned.* The same policies on a real AgentCore Gateway in ENFORCE mode, and what changes | AWS | |
| 03 | Denied or absent | *Planned.* A sandbox that denies by policy, compared with a world where the tool does not exist | AWS | |
| 04 | Audit kit | *Planned.* A read-only check of an AgentCore account's Gateway, Policy and Identity setup | AWS, read-only | |
| 05 | Attack evals | *Planned.* Attack success rate and session cost before and after the policies | AWS | |

## How each lab is written

Every lab in this series has the same two parts:

1. **`README.md` explains what happens**, in words and diagrams, the way the AgentCore
   documentation explains a service: an overview, a diagram of the parts and how a call flows
   through them, the runs and their results, and "What this shows, and what it does not".
   Diagrams are Mermaid blocks, so GitHub draws them and they stay editable as text.
2. **An "Agent setup" section near the top of the README** links to the lab's `AGENT-PROMPT.md`:
   step-by-step instructions a coding agent follows to stand the lab up. It always covers
   prerequisites, the cloud resources it creates (and their cost), install or deploy, run,
   verify (the exact results to expect), and teardown. A lab that creates AWS resources tears
   them down with one command.

## Running the AgentCore labs

The AgentCore labs use the real policy engine, so unlike the labs in `labs/` they need one
`npm install` in the repository root before the first run. Lab 01 needs nothing else. The AWS
labs will say what they create, what it costs, and how to remove it with one command.
