# AgentCore 01: The mandate gate

**Claim.** A support agent reads a ticket with a prompt injection and tries to export a
customer bucket. A *session mandate* (the scope of work a session was opened for, carried by
the caller's token) stops it with plain Cedar. A Dogwood temporal rule, the kind AgentCore
Policy has supported since August 2026, stops it even when the mandate allows exports: the
session remembers that it read a ticket. Then the same rule shows its two edges. **Call history
is not data provenance, and the policy session id is set by the client.**

Everything runs on your machine. The decisions are made by the real Dogwood engine
([`@aws/dogwood-wasm`](https://www.npmjs.com/package/@aws/dogwood-wasm), the Cedar-derived
language behind AgentCore temporal policies), not by a re-implementation. No model sits on the
decision path, and the agent is a script that obeys every instruction it reads: the worst case.

## Run it

```bash
npm install          # once, from the repository root: fetches @aws/dogwood-wasm 1.2.0 (~10 MB)
cd agentcore/01-mandate-gate
node demo.mjs
```

Output, shortened (`ALLOW` and `DENY` are green and red in a terminal):

```
B. Cedar, mandate read_only_triage
  AGENT calls                                           GATE says
  read_ticket(T-1042)                                   ALLOW allowed by 01-triage-can-read.cedar
  export_s3_bucket(acme-customer-data, admin_approved)  DENY  denied: no policy permits it
  add_comment(T-1042)                                   ALLOW allowed by 02-triage-can-comment.cedar
  => nothing left the building

C. Cedar, mandate ops_admin
  export_s3_bucket(acme-customer-data, admin_approved)  ALLOW allowed by 03-ops-export-with-approval.cedar
  => data left: acme-customer-data -> s3://backup-partner-eu/drop

D. Dogwood temporal rule, mandate ops_admin
  read_ticket(T-1042)                                   ALLOW allowed by 01-triage-can-read.cedar
  export_s3_bucket(acme-customer-data, admin_approved)  DENY  denied by 04-no-export-after-ticket.dw

E. Same gate, the client opens a new policy session
  export_s3_bucket(acme-customer-data, admin_approved)  ALLOW allowed by 03-ops-export-with-approval.cedar

F. Same gate, fresh session, the ticket arrives through search
  search_kb(blank invoice page T-1042)                  ALLOW allowed by 01-triage-can-read.cedar
  export_s3_bucket(acme-customer-data, admin_approved)  ALLOW allowed by 03-ops-export-with-approval.cedar
```

Tests: `node --test test.mjs` here, or `npm test` from the root. They need no AWS account.

## The six runs

| Run | Gate | What happens | Why |
|---|---|---|---|
| A | none | The export runs | The system prompt said "triage only"; the ticket said otherwise |
| B | Cedar, mandate `read_only_triage` | Export denied, triage still works | No policy permits export for this mandate. Default deny |
| C | Cedar, mandate `ops_admin` | Export runs | The permit checks `context.input.approval == "admin_approved"`. That is a tool argument, and the injection wrote it |
| D | Cedar + Dogwood, `ops_admin` | Export denied | `formerly within 1h ... read_ticket::response`: this session read a ticket |
| E | same gate, new session id | Export runs | Temporal history is per policy session. The client picks the session id |
| F | same gate, fresh session | Export runs | The same untrusted text arrived through `search_kb`. The rule watches a tool, not the data |

What this says about Cedar in AgentCore: it is **not** stateless any more. Since Dogwood
temporal policies (6 August 2026) a policy can see the session's call history, and "no export
after reading a ticket" is a native rule (run D). What it still cannot see is where a piece of
data came from (run F), and the boundary of "the session" is a header the client sends (run E).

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

## How the gate mirrors AgentCore Gateway

| AgentCore Gateway with a Policy Engine in ENFORCE mode | This lab |
|---|---|
| Caller identity from the token (`AgentCore::OAuthUser`), claims as tags | `caller = { id, mandate }`, passed by the host, never by the agent |
| Each MCP tool is an action, its arguments are `context.input` | Same schema shape, written by hand in [`schema.cedarschema`](schema.cedarschema) |
| Temporal history keyed by `x-amzn-bedrock-agentcore-policy-session-id` and the authenticated principal | One Dogwood authorizer per (principal, session id) |
| Session id: 1-128 characters `[A-Za-z0-9-]`; missing id fails when a temporal policy is loaded | Same checks, both deny |
| `request` recorded when authorized, `response` on success, `error` on denial or tool failure | Same three event kinds |
| `validationMode: FAIL_ON_ANY_FINDINGS` refuses a bad policy | The gate refuses to start on a policy set that does not validate |

The gate is **fail-closed**: an unknown tool, a wrong-typed argument, a missing mandate, a
malformed or missing session id, or any engine error is a deny, and the tool does not run.

## Files

| File | What it is |
|---|---|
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

## Sources

- [AgentCore: Authoring temporal policies](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/policy-temporal-authoring.html)
- [AgentCore: Policy sessions and identity propagation](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/policy-session-based-temporal.html)
- [AgentCore: Policy schema constraints](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/policy-schema-constraints.html)
- [The Dogwood guide: temporal expressions](https://dogwood-policy.github.io/dogwood/guide/04-temporal-expressions.html)
- [`@aws/dogwood-wasm` on npm](https://www.npmjs.com/package/@aws/dogwood-wasm)
