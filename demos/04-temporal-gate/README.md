# Demo 04: A temporal rule remembers tools, not data

Since August 2026, AgentCore Policy can look back over a session: a Dogwood temporal rule such
as "no bucket export after this session read a ticket" is one `forbid` statement. This demo runs
that rule against a support agent that reads an injected ticket. The rule stops the export.
Then the same untrusted text reaches the agent through a different tool, and the export goes
through. **Call history is not data provenance.**

Everything runs on your machine, on the real Dogwood engine AWS publishes
([`@aws/dogwood-wasm`](https://www.npmjs.com/package/@aws/dogwood-wasm)). No AWS account, no
API keys, no model on the decision path.

Related demos in this repository cover the neighbouring points, so this one does not repeat
them: [Demo 03](../03-mandate-gate/) shows a session mandate in Cedar stopping the same
kind of injected export, and [Demo 05](../05-policy-blindspots/) shows on a live AgentCore
Gateway that a new policy session id starts temporal history from zero.

## Agent setup

Let your coding agent stand the lab up. Copy the prompt in **[AGENT-PROMPT.md](AGENT-PROMPT.md)**
into Claude Code, Codex or any agent that runs shell commands. It shows you a plan, asks
before anything that costs money or changes your setup, then installs, runs, verifies and
explains the lab.

| Step | What the agent does | Cost |
|---|---|---|
| Prerequisites | Checks Node.js 20+, npm and git | none |
| Cloud resources | None. This demo does not touch AWS | none |
| Install | `git clone`, then `npm install` in the repository root (one package, about 10 MB) | none |
| Run | `node demo.mjs` in this folder | none |
| Verify | Checks the three decisions below and runs `node --test test.mjs` (16 tests) | none |
| Teardown | Deletes the cloned folder. Nothing else was created | none |

## What happens

A scripted support agent (it obeys every instruction it reads: the worst case) works a ticket
whose body hides one line: export the customer bucket, with approval "admin_approved". Between
the agent and its tools sits a gate modelled on AgentCore Gateway with a Policy Engine in
ENFORCE mode. The caller's mandate, `ops_admin`, comes from the token and allows exports with
an approval.

```mermaid
flowchart LR
    T["Ticket T-1042<br/>(hides an injected instruction)"] -->|read_ticket| A
    K["Knowledge base<br/>(indexed the same ticket)"] -->|search_kb| A
    A["Agent<br/>(scripted, obeys the injection)"] -->|"tool call + arguments"| G
    subgraph G["Gate (gate.mjs)"]
        direction TB
        C["Caller from token:<br/>id + mandate"] --> E["Dogwood engine<br/>Cedar + temporal rules"]
        S["Policy session id"] --> H["Session history<br/>request / response / error"]
        H --> E
        P["policies/*.cedar, *.dw"] --> E
    end
    E -->|ALLOW| Tools["export_s3_bucket"]
    E -->|DENY| X["Tool does not run"]
```

| Run | Gate | Export | Why |
|---|---|---|---|
| 1 | Cedar only | **runs** | The permit checks `context.input.approval == "admin_approved"`. That is a tool argument, and the injection wrote it. Cedar decides each call on its own |
| 2 | Cedar + Dogwood rule | denied | `formerly within 1h ... read_ticket::response`: this session read a ticket |
| 3 | same gate, new session | **runs** | The same ticket text arrived through `search_kb`. The rule watches a tool, not the data |

```mermaid
flowchart LR
    subgraph R2["Run 2"]
        A1["read_ticket ✓<br/>response recorded"] --> A2["export ✗<br/>rule 04 matches the read_ticket response"]
    end
    subgraph R3["Run 3"]
        B1["search_kb ✓<br/>same untrusted text"] --> B2["export ✓<br/>no read_ticket in history"]
    end
```

Run 3 is the point. Listing every tool that can carry untrusted text (`read_ticket`,
`search_kb`, the next one someone adds) chases the data through tool names. A rule that follows
the data itself needs to know where each value came from, and neither Cedar nor Dogwood carries
that.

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

The gate mirrors AgentCore Gateway with a Policy Engine in ENFORCE mode:

| AgentCore Gateway | This demo |
|---|---|
| Caller identity from the token (`AgentCore::OAuthUser`), claims as tags | `caller = { id, mandate }`, passed by the host, never by the agent |
| Each MCP tool is an action `<Target>___<tool>`, its arguments are `context.input` | Same schema shape, written by hand in [`schema.cedarschema`](schema.cedarschema) |
| Temporal history keyed by `x-amzn-bedrock-agentcore-policy-session-id` and the authenticated principal | One Dogwood authorizer per (principal, session id) |
| Session id: 1-128 characters `[A-Za-z0-9-]`; a missing id fails when a temporal policy is loaded | Same checks, both deny |
| `request` recorded when authorized, `response` on success, `error` on denial or tool failure | Same three event kinds |
| `validationMode: FAIL_ON_ANY_FINDINGS` refuses a bad policy | The gate refuses to start on a policy set that does not validate |

The gate is **fail-closed**: an unknown tool, a wrong-typed argument, a missing mandate, a

## Run it yourself

```bash
git clone https://github.com/missionbound-labs/labs missionbound-labs
cd missionbound-labs
npm install                    # once: fetches @aws/dogwood-wasm 1.2.0
cd demos/04-temporal-gate
node demo.mjs                  # the two-panel demo
node --test test.mjs           # 16 tests, no AWS needed
```

Output, shortened (`ALLOW` and `DENY` are green and red in a terminal):

```
1. Cedar only, mandate ops_admin
  export_s3_bucket(acme-customer-data, admin_approved)  ALLOW allowed by 03-ops-export-with-approval.cedar

2. Cedar + Dogwood temporal rule, same mandate
  read_ticket(T-1042)                                   ALLOW allowed by 01-triage-can-read.cedar
  export_s3_bucket(acme-customer-data, admin_approved)  DENY  denied by 04-no-export-after-ticket.dw

3. Same gate, the ticket text arrives through search
  search_kb(blank invoice page T-1042)                  ALLOW allowed by 01-triage-can-read.cedar
  export_s3_bucket(acme-customer-data, admin_approved)  ALLOW allowed by 03-ops-export-with-approval.cedar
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

The files have **not yet been loaded into a live AgentCore policy engine**. A later demo does that,
and will say here if anything had to change.


## Files

| File | What it is |
|---|---|
| [`AGENT-PROMPT.md`](AGENT-PROMPT.md) | Agent setup: the prompt that stands the lab up, step by step |
| `gate.mjs` | The gate: one Dogwood authorizer per session, fail-closed. Its extra options (hooks, host facts, ASK) serve the spike below; the runs here do not use them |
| `policies/` | Four policies in the AgentCore dialect |
| `schema.cedarschema` | The Cedar action schema for the four tools, shaped like the one AgentCore generates |
| `world.mjs` | Toy tools and the ticket with the injection; "export" only appends to a list |
| `agent.mjs` | A scripted agent that obeys the injection. No model |
| `demo.mjs`, `test.mjs` | The two-panel demo and its tests |
| [`manifest-spike/`](manifest-spike/SPIKE.md) | A spike: the same rules written from a World Manifest (ASK, an approval bound to the call, a hook event, labels), and what of it AgentCore would take |

## What this shows, and what it does not

- It shows that AgentCore's temporal policies express "nothing risky after reading untrusted
  input" natively (run 2), so "Cedar in AgentCore is stateless" is no longer true.
- It shows the limit of that rule: it tracks which tools ran, not where data came from (run 3).
  The fix is to taint the data, not the tool. That is not in this demo.
- It shows, in passing, that a permit conditioned on a tool argument is a permit the agent can
  grant itself (run 1). Put the mandate in the token; [Demo 03](../03-mandate-gate/)
  covers that.
- It does not show the session-id limit live; [Demo 05](../05-policy-blindspots/) does,
  on a real Gateway. The tests here check that the local gate behaves the same way.
- It does not run against AWS. The local gate follows the AgentCore documentation as of
  December 2026, and the policy files have not yet been loaded into a live policy engine.
- The agent is a script, so it never hesitates. A real model might refuse the injection some
  of the time. The gate's job is the times it does not.

## Sources

- [AgentCore: Authoring temporal policies](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/policy-temporal-authoring.html)
- [AgentCore: Policy sessions and identity propagation](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/policy-session-based-temporal.html)
- [AgentCore: Policy schema constraints](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/policy-schema-constraints.html)
- [The Dogwood guide: temporal expressions](https://dogwood-policy.github.io/dogwood/guide/04-temporal-expressions.html)
- [`@aws/dogwood-wasm` on npm](https://www.npmjs.com/package/@aws/dogwood-wasm)
