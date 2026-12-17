# Spike: Demo 04's rules from a World Manifest, as Dogwood policies

**Question.** Can the rules a World Manifest gives the support desk of Demo 04 be
written as Dogwood policies, and would those policies load into an AgentCore policy engine?
(A World Manifest here is a declarative description of an agent's world: its tools, which
inputs are untrusted, which actions need a person's approval, and the facts a decision may
use, such as labels on data and a hash of the call.)

**Short answer.** Locally, on the Dogwood engine, almost all of it can be written, but only with
a host that does three things the engine does not: it reads an annotation to turn a deny into
ASK, it records events the agent cannot fake (a hook, a person's approval), and it hands in
facts the agent cannot write (the call hash). AgentCore gives a policy none of these three: it
records only the gateway's own tool calls, offers `context.input` only, documents no custom
information providers, and has no ASK. So in AgentCore the rule shrinks back to what
Demo 04 already has: a plain deny after a tool ran.

Everything here runs locally: `node spike.mjs` walks through it, `node --test spike.test.mjs`
checks it (23 tests). Nothing was loaded into a live AgentCore policy engine.

## The steps and what came out

| # | Step | Local Dogwood | AgentCore |
|---|---|---|---|
| 1 | Mark the export rule `@manifest("ask")` and turn its deny into ASK | Works, in the gate. The engine still says deny; annotations never change a match | No ASK outcome. The documentation does not mention annotations; the engine would deny |
| 2 | Approval is a person's event, bound to the call hash | Works: matches this exact call, expires after 15 minutes, counts once | Does not carry over: no host-recorded events, no call hash, and history is kept per principal |
| 3 | "A ticket was read" is a hook's event | Works: the rule watches the hook, not the tool | Events come only from tool calls through the gateway. The nearest form is the tool's own `response`, which is Demo 04's original rule |
| 4 | Labels and the call hash as information providers, not implemented | Declared, they type-check and lower, and fail closed at decision time. The call hash cannot be a provider inside a temporal pattern | Custom providers are not documented; only the built-in Bedrock Guardrails provider is |
| 5 | Tests, and a check that the policies fit AgentCore | 16 existing + 23 spike tests pass | Of 7 policy files, 4 pass the offline check, 1 passes but carries an annotation the docs do not cover, 2 fail (below) |

## What translates without losing meaning

- **Mandates and permits.** "Only an `ops_admin` session may export" is a Cedar `permit` on a
  token claim, the same in the manifest's terms, in Dogwood and in AgentCore
  (`01`, `02`, `03-ops-may-export.cedar`, `06-approver-may-approve.agentcore.cedar`).
- **"After X, within a window, forbid Y", when X is a tool call through the gateway.** Dogwood's
  `formerly within 1h ...::response` says it exactly, and AgentCore takes it. This is
  Demo 04's own rule 04.
- **An approval bound to one exact call, with expiry and single use, in local Dogwood.**
  [`04-ask-export-after-ticket.dw`](policies/04-ask-export-after-ticket.dw):

  ```
  unless temporal {
    !AgentCore::Action::"Storage___export_s3_bucket"::response{ eventResource: resource,
        input.bucket: context.input.bucket, input.destination: context.input.destination }
    since within 15m
    AgentCore::Action::"Human___approve"::response{ eventResource: resource,
        input.callHash: context.manifest.callHash }
  };
  ```

  An approval of another call, an approval in another session, and a second use all ask again
  (tests "approval: ..."). The hash is computed by the host
  ([`spike.mjs`](spike.mjs), `callHash`), not by the engine, and the agent cannot write it:
  a hash field in the tool arguments fails schema validation, so the call is refused.

## What translates only with a host around the engine

- **ASK.** Dogwood keeps `@manifest("ask")` (it survives lowering to Cedar) but never matches on
  it, and its verdicts are only allow and deny. The gate turns a deny into ASK when every rule
  that decided it carries the annotation. That alone was wrong: when no `permit` applies,
  Cedar still names the matching `forbid` as the reason, so the gate asked a person to approve
  a call that approval could never allow. The gate now also keeps a shadow history per
  session, decided by the policy set without the asking rules, and asks only when that shadow
  allows. One verdict from the engine is not enough to tell "denied only because a person has
  not approved yet" from "denied".
- **Hook events and a person's approval.** The gate records them with `record()`, a host API
  that is not a tool, so the agent cannot reach it (tests "the agent cannot approve" and "the
  agent cannot fire the hook event itself"). The engine accepts them as ordinary history events
  of actions declared in the schema.
- **The call hash.** It goes in as a context group (`context.manifest.callHash`) the host
  computes. Dogwood is fine with that; the schema just has to declare it.

## What does not translate, and why

- **Labels (where a value came from).** `Manifest::Labels` declares the fact Demo 04 says
  neither Cedar nor Dogwood carries, so rule 05 ("no export whose destination came from
  untrusted data") can be written and validated. Without an implementation, every export fails
  closed with "provider `Manifest::Labels` has no `implementation`". The host cannot hand the
  value in either: `@aws/dogwood-wasm` 1.2.0 refuses a `context.providers` group the schema does
  not declare. The value itself needs something that follows data through the session, which
  no policy engine here does. Declaring the provider names the gap; it does not close it.
- **The call hash as a provider.** A provider call cannot stand in a temporal pattern (a parse
  error, test "a provider cannot stand in a temporal pattern"), and outside one there is nothing
  to compare it with. So the hash has to be a context field, and AgentCore has no context
  field but `context.input`.
- **Anything of the above in AgentCore.** The offline check
  ([`agentcore-check.mjs`](agentcore-check.mjs)) finds, for the World Manifest form of rule 04:
  `Hooks___ticket_read` and `Human___approve` are not gateway tools (the engine records events
  only for tool calls through the gateway), and `context.manifest` is not available. Rule 05
  calls a custom provider. Both fail validation against the schema AgentCore would generate
  ([`schema.agentcore.cedarschema`](schema.agentcore.cedarschema)).
- **An approval in AgentCore at all.** The nearest legal form
  ([`04-ask-export-after-ticket.agentcore.dw`](policies/04-ask-export-after-ticket.agentcore.dw))
  makes the approval a call to a gateway tool, `Approvals___approve_export`, matched by
  bucket and destination. It passes the check, and it does not work:
  - temporal history is kept per principal and session, so a person who approves with their
    own token writes into their own history, and the agent's export still waits (test "the
    person's approval lands in the person's history");
  - if the agent's own token may call the approval tool, the injected agent approves itself and
    exports (test "the injection approves itself");
  - matched by arguments instead of a hash, one approval covers any export with that bucket and
    destination, whatever the other arguments say (test "matched by arguments").

## Why, in one line

A World Manifest's facts come from the host: a hook saw a read, a person approved, the host
hashed the call, a tracker labelled a value. AgentCore's policy engine sees only what passes
through the gateway, the tool calls and their arguments, and has no way in for the host's
facts. Locally the gate is that way in.

## How the AgentCore check works, and its limits

[`agentcore-check.mjs`](agentcore-check.mjs) checks each policy file offline against what the
AgentCore documentation states as of December 2026: actions must be gateway tools; event kinds
are `request`, `response`, `error`; context is `context.input` only; temporal predicates need
`eventResource: resource`; windows are at most 24h; at most 3 temporal operators per policy;
the only provider is Bedrock Guardrails. Then it validates the file with the Dogwood engine
against the AgentCore-shaped schema. It is not AgentCore. Points it cannot settle:

- whether AgentCore accepts a custom annotation such as `@manifest("ask")` (the docs are
  silent; Cedar's grammar allows annotations);
- whether a Gateway interceptor could stand in for the host (record events, add context);
  this spike did not read the interceptor documentation;
- whether the deny AgentCore returns names the deciding policy, which a client would need to
  turn an annotated deny into ASK on its side.

A live policy engine settles all three; a later demo loads policies into one.

## Files

| File | What it is |
|---|---|
| [`policies/03-ops-may-export.cedar`](policies/03-ops-may-export.cedar) | Export permit for `ops_admin`, without the approval argument |
| [`policies/04-ask-export-after-ticket.dw`](policies/04-ask-export-after-ticket.dw) | The World Manifest form: hook event, ASK, approval by call hash. Local only |
| [`policies/04-ask-export-after-ticket.agentcore.dw`](policies/04-ask-export-after-ticket.agentcore.dw) | The nearest form AgentCore's documented constraints allow |
| [`policies/05-no-export-of-untrusted-data.dw`](policies/05-no-export-of-untrusted-data.dw) | A label rule over an unimplemented provider |
| [`policies/06-approver-may-approve.agentcore.cedar`](policies/06-approver-may-approve.agentcore.cedar) | Who may call the approval tool in the AgentCore form |
| [`schema.cedarschema`](schema.cedarschema) | Local schema: Demo 04's tools plus the hook, the approval and the call hash |
| [`schema.agentcore.cedarschema`](schema.agentcore.cedarschema) | What AgentCore would generate: gateway tools, `context.input` only |
| [`providers.json`](providers.json) | `Manifest::Labels`, `Manifest::CallHash`, declared without implementation |
| [`spike.mjs`](spike.mjs) | Wiring (call hash, hook, gates) and the walk-through |
| [`agentcore-check.mjs`](agentcore-check.mjs) | The offline AgentCore check |
| [`spike.test.mjs`](spike.test.mjs) | 23 tests |

The gate itself is Demo 04's [`gate.mjs`](../gate.mjs), with options added for this spike
(`schema`, `hooks`, `facts`, `providers`, `record()`, ASK). Demo 04's own runs and its 16 tests
do not use them and behave as before.
