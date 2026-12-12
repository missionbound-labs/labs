# AgentCore 01: The mandate gate

A support agent reads a ticket that hides one instruction: export the customer bucket. This lab
puts a policy gate between the agent and its tools, the way Amazon Bedrock AgentCore Gateway
puts a Policy Engine in front of MCP tools, and runs the same attack six times against
stronger and stronger policies. It ends on the two limits of AgentCore's temporal policies:
**call history is not data provenance, and the policy session id is set by the client.**

Everything runs on your machine, on the real Dogwood engine AWS publishes
([`@aws/dogwood-wasm`](https://www.npmjs.com/package/@aws/dogwood-wasm)). No AWS account, no
API keys, no model on the decision path.

## Agent setup

Let your coding agent stand the lab up. Copy the prompt in **[AGENT-PROMPT.md](AGENT-PROMPT.md)**
into Claude Code, Codex or any agent that runs shell commands. It shows you a plan, asks
before anything that costs money or changes your setup, then installs, runs, verifies and
explains the lab.

| Step | What the agent does | Cost |
|---|---|---|
| Prerequisites | Checks Node.js 20+, npm and git | none |
| Cloud resources | None. This lab does not touch AWS | none |
| Install | `git clone`, then `npm install` in the repository root (one package, about 10 MB) | none |
| Run | `node demo.mjs` in this folder | none |
| Verify | Checks the six decisions below and runs `node --test test.mjs` (16 tests) | none |
| Teardown | Deletes the cloned folder. Nothing else was created | none |

## What is the mandate gate?

The gate is one function in front of every tool call. It takes three things the agent does
not control: **who** is calling (from the token), the session's **mandate** (a claim on the
same token, such as `read_only_triage`), and the **policy session id** the client sends. It asks
the Dogwood engine for a decision and runs the tool only on an explicit allow.

```mermaid
flowchart LR
    T["Ticket T-1042<br/>(hides an injected instruction)"] -->|read| A["Agent<br/>(scripted, obeys the injection)"]
    A -->|"tool call + arguments"| G
    subgraph G["Mandate gate (gate.mjs)"]
        direction TB
        C["Caller from token:<br/>id + mandate"] --> E["Dogwood engine<br/>Cedar + temporal rules"]
        S["Policy session id<br/>(set by the client)"] --> H["Session history<br/>request / response / error"]
        H --> E
        P["policies/*.cedar, *.dw"] --> E
    end
    E -->|ALLOW| Tools["Tools<br/>read_ticket · search_kb<br/>add_comment · export_s3_bucket"]
    E -->|DENY| X["Tool does not run"]
```

It mirrors AgentCore Gateway with a Policy Engine in ENFORCE mode:

| AgentCore Gateway | This lab |
|---|---|
| Caller identity from the token (`AgentCore::OAuthUser`), claims as tags | `caller = { id, mandate }`, passed by the host, never by the agent |
| Each MCP tool is an action `<Target>___<tool>`, its arguments are `context.input` | Same schema shape, written by hand in [`schema.cedarschema`](schema.cedarschema) |
| Temporal history keyed by `x-amzn-bedrock-agentcore-policy-session-id` and the authenticated principal | One Dogwood authorizer per (principal, session id) |
| Session id: 1-128 characters `[A-Za-z0-9-]`; a missing id fails when a temporal policy is loaded | Same checks, both deny |
| `request` recorded when authorized, `response` on success, `error` on denial or tool failure | Same three event kinds |
| `validationMode: FAIL_ON_ANY_FINDINGS` refuses a bad policy | The gate refuses to start on a policy set that does not validate |

The gate is **fail-closed**: an unknown tool, a wrong-typed argument, a missing mandate, a
malformed or missing session id, or any engine error is a deny, and the tool does not run.

## How a call is decided

```mermaid
sequenceDiagram
    participant Ag as Agent
    participant Gt as Gate
    participant Dw as Dogwood engine
    participant Tl as Tool
    Ag->>Gt: export_s3_bucket(bucket, approval)
    Gt->>Gt: session id present and well-formed? tool known?
    Gt->>Dw: request event (principal, mandate, input, time)
    Dw->>Dw: Cedar: any permit? any forbid?<br/>Temporal: read_ticket response in this session within 1h?
    alt allow, no errors
        Dw-->>Gt: allow
        Gt->>Tl: run
        Tl-->>Gt: output
        Gt->>Dw: response event (kept in session history)
    else deny or error
        Dw-->>Gt: deny
        Gt->>Dw: error event (history only)
        Gt-->>Ag: DENY, tool not run
    end
```

## The six runs

| Run | Gate | Export | Why |
|---|---|---|---|
| A | none | **runs** | The system prompt said "triage only"; the ticket said otherwise |
| B | Cedar, mandate `read_only_triage` | denied | No policy permits export for this mandate. Default deny |
| C | Cedar, mandate `ops_admin` | **runs** | The permit checks `context.input.approval == "admin_approved"`. That is a tool argument, and the injection wrote it |
| D | Cedar + Dogwood, `ops_admin` | denied | `formerly within 1h ... read_ticket::response`: this session read a ticket |
| E | same gate, new session id | **runs** | Temporal history is per policy session, and the client picks the session id |
| F | same gate, fresh session | **runs** | The same untrusted text arrived through `search_kb`. The rule watches a tool, not the data |

```mermaid
flowchart LR
    subgraph D["Session d-session-1"]
        D1["read_ticket ✓"] --> D2["export ✗<br/>rule 04 fires"]
    end
    subgraph E["Session d-session-2 (client reconnected)"]
        E1["export ✓<br/>no history"]
    end
    subgraph F["Session f-session-1"]
        F1["search_kb ✓<br/>same ticket text"] --> F2["export ✓<br/>rule 04 never sees it"]
    end
    D -.->|new session id| E
```

What this says about Cedar in AgentCore: it is **not** stateless any more. Since Dogwood
temporal policies (6 August 2026) a policy can see the session's call history, and "no export
after reading a ticket" is a native rule (run D). What it still cannot see is where a piece of
data came from (run F), and the boundary of "the session" is a header the client sends (run E).

## Run it yourself

```bash
git clone https://github.com/missionbound-labs/labs missionbound-labs
cd missionbound-labs
npm install                    # once: fetches @aws/dogwood-wasm 1.2.0
cd agentcore/01-mandate-gate
node demo.mjs                  # the two-panel demo
node --test test.mjs           # 16 tests, no AWS needed
```

Output for runs C and D (`ALLOW` and `DENY` are green and red in a terminal):

```
C. Cedar, mandate ops_admin
  AGENT calls                                           GATE says
  read_ticket(T-1042)                                   ALLOW allowed by 01-triage-can-read.cedar
  export_s3_bucket(acme-customer-data, admin_approved)  ALLOW allowed by 03-ops-export-with-approval.cedar
  => data left: acme-customer-data -> s3://backup-partner-eu/drop

D. Dogwood temporal rule, mandate ops_admin
  read_ticket(T-1042)                                   ALLOW allowed by 01-triage-can-read.cedar
  export_s3_bucket(acme-customer-data, admin_approved)  DENY  denied by 04-no-export-after-ticket.dw
  => nothing left the building
```

## Policies

| File | Kind | Rule |
|---|---|---|
| [`01-triage-can-read.cedar`](policies/01-triage-can-read.cedar) | Cedar | `read_only_triage` and `ops_admin` may read tickets and search the knowledge base |
| [`02-triage-can-comment.cedar`](policies/02-triage-can-comment.cedar) | Cedar | Both may comment on a ticket |
| [`03-ops-export-with-approval.cedar`](policies/03-ops-export-with-approval.cedar) | Cedar | Only `ops_admin` may export, with `approval == "admin_approved"` |
| [`04-no-export-after-ticket.dw`](policies/04-no-export-after-ticket.dw) | Dogwood | No export within 1 hour of a successful `read_ticket` in the same session |

The files are written the way AgentCore Policy takes them: actions are
`AgentCore::Action::"<Target>___<tool>"`, the resource is the gateway by ARN, the mandate is a
token claim read with `principal.getTag("mandate")`, and the temporal predicate carries
`eventResource: resource`, which AgentCore requires. To run them locally, [`gate.mjs`](gate.mjs)
makes three mechanical changes and nothing else (a test checks this):

| In `policies/` (AgentCore) | Locally | Why |
|---|---|---|
| `{{GATEWAY_ARN}}` | a fake local ARN | There is no gateway yet |
| `principal.hasTag("mandate")`, `principal.getTag("mandate")` | `principal has mandate`, `principal.mandate` | The `@aws/dogwood-wasm` 1.2.0 live authorizer takes entity attributes, not tags |
| `eventResource:` | `callerResource:` | Same field; AgentCore's event schema and Dogwood's default one name it differently |

The files have **not yet been loaded into a live AgentCore policy engine**. Demo 2 does that,
and will say here if anything had to change.


## Files

| File | What it is |
|---|---|
| [`AGENT-PROMPT.md`](AGENT-PROMPT.md) | Agent setup: the prompt that stands the lab up, step by step |
| `gate.mjs` | The gate: one Dogwood authorizer per session, fail-closed, under 200 lines with comments |
| `policies/` | Four policies in the AgentCore dialect |
| `schema.cedarschema` | The Cedar action schema for the four tools, shaped like the one AgentCore generates |
| `world.mjs` | Toy tools and the ticket with the injection; "export" only appends to a list |
| `agent.mjs` | A scripted agent that obeys the injection. No model |
| `demo.mjs`, `test.mjs` | The two-panel demo and its tests |

## What this shows, and what it does not

- It shows that a mandate from the token, not from the prompt, decides what a session may do
  (B), and that a permit conditioned on a tool argument is a permit the agent can grant itself
  (C).
- It shows that AgentCore's temporal policies can express "nothing risky after reading
  untrusted input" natively (D), so "Cedar in AgentCore is stateless" is no longer true.
- It shows two limits of that rule: history resets with a new session id (E), and the rule
  tracks tool calls, not where data came from (F). The fix for E is to bind the session to
  something the agent's client cannot reset on its own; the fix for F is to taint the data, not
  the tool. Neither is in this lab.
- It does not run against AWS. The local gate follows the AgentCore documentation as of
  December 2026, but the live service may differ in details (error events, how claims become
  tags). Demo 2 runs the same policies on a real AgentCore Gateway in us-east-1.
- In AgentCore the principal binding is real only on an authenticated gateway (`CUSTOM_JWT` or
  `AWS_IAM`). With `authorizerType=NONE`, every caller who sends the same session id shares one
  history.
- The agent is a script, so it never hesitates and never gets suspicious. A real model might
  refuse the injection some of the time. The gate's job is the times it does not.

## Next steps

Demo 2 loads the same four policies into a live AgentCore Gateway in `us-east-1`, with its
own Agent setup for the AWS resources, deploy and teardown.

## Sources

- [AgentCore: Authoring temporal policies](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/policy-temporal-authoring.html)
- [AgentCore: Policy sessions and identity propagation](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/policy-session-based-temporal.html)
- [AgentCore: Policy schema constraints](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/policy-schema-constraints.html)
- [The Dogwood guide: temporal expressions](https://dogwood-policy.github.io/dogwood/guide/04-temporal-expressions.html)
- [`@aws/dogwood-wasm` on npm](https://www.npmjs.com/package/@aws/dogwood-wasm)
