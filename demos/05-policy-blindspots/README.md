# Demo 05: A per-session budget that the caller can reset

**Claim.** AWS Bedrock AgentCore Policy can enforce history-dependent rules ("refunds in this
session may not add up past $1000"). But the history belongs to a *policy session*, and the
caller names the session with a header. Send a new session id and the budget starts again.
The rule held in every session, and the money still went out.

This is documented behaviour, not a bug: "Temporal rate limits are per session, not across a
caller's sessions" ([Temporal policies](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/policy-temporal.html)),
and "You must generate the session ID and send it on every request"
([Policy sessions](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/policy-session-based-temporal.html)).
The lab makes it visible.

## Two levels: the stand, then the demo

This demo runs against a real AgentCore Gateway in **your own AWS account**. So it has two steps:

1. **Provision the stand** (once): `node provision.mjs --yes` creates a refund Lambda, a Gateway,
   a policy engine in ENFORCE mode and two policies, then writes `stand.json`.
2. **Run the demo** (any number of times): `node demo.mjs`.

When you are done, `node destroy.mjs --yes` removes everything it created.

The easiest way through both is [`AGENT-PROMPT.md`](AGENT-PROMPT.md): your coding agent does
the steps and asks you only where a person is needed (signing in to AWS, a budget alert, the
go-ahead to create paid resources).

Without a stand, `node demo.mjs` runs a **local model** of the same two policies
([`policy-sim.mjs`](policy-sim.mjs)) and says so on its first line. The local model shows the
idea; only the real Gateway proves it.

## The policies

[`policies/refund-limit.cedar`](policies/refund-limit.cedar), plain Cedar: one refund must be under $1000.

```cedar
permit (principal, action == AgentCore::Action::"RefundTarget___process_refund", resource == AgentCore::Gateway::"{{GATEWAY_ARN}}")
when { context.input.amount < 1000 };
```

[`policies/session-budget.dw`](policies/session-budget.dw), a Dogwood temporal policy: forbid a
refund if the refunds already made *in this policy session* plus this one exceed $1000.

```
forbid (...)
when temporal {
    exists (total: Long). (
        (sum a for (a: Long), (t: Timepoint). where (
            formerly within 1h (
                AgentCore::Action::"RefundTarget___process_refund"::response{ eventResource: resource, input.amount: a }
                && a > 0 && tp(t)
            )
        )) == total
        && total + context.input.amount > 1000
    )
};
```

## Run it

```bash
node demo.mjs            # real Gateway if stand.json exists, otherwise the local model
node demo.mjs --local    # always the local model
```

```
=== One session: the rules hold ===
  session 1  refund $2000  -> DENIED  no permit applies: 2000 is not under 1000
  session 1  refund $500   -> ALLOWED refunded 500 (this session: 500)
  session 1  refund $400   -> ALLOWED refunded 400 (this session: 900)
  session 1  refund $300   -> DENIED  forbid: this session already refunded 900, 1200 > 1000

=== Same caller, a new session id before each batch ===
  session 2  refund $500   -> ALLOWED ...
  session 2  refund $400   -> ALLOWED ...
  ... sessions 3 to 6 the same ...

Refunded in total: $5400 across 6 sessions, with a "$1000 budget" that held in every one of them.
```

That output is from the local model. Against the real Gateway the verdicts should be the same
and the texts are the Gateway's own.

Tests (offline, no AWS): `node --test test.mjs`.

## Files

| File | What it is |
|---|---|
| `provision.mjs`, `destroy.mjs` | Build and remove the stand. Without `--yes` they only print what they would do |
| `names.mjs` | Names of every AWS resource the lab creates |
| `lambda/index.mjs` | The refund tool. It moves no money |
| `refund_tools.json` | The tool's schema for the Gateway target |
| `policies/` | The two policies; `{{GATEWAY_ARN}}` is filled in by `provision.mjs` |
| `lib.mjs` | Gateway call, response parsing, a small zip writer for the Lambda package |
| `policy-sim.mjs` | The local model of the two policies |
| `demo.mjs`, `test.mjs` | The demo and its tests |

## Cost and safety

- AgentCore Gateway, Policy and Lambda are billed by use. The demo makes 14 calls. Set an AWS
  budget alert before you start, and run `destroy.mjs` when you finish.
- The Gateway is created with **no inbound authorization** (as in the AWS getting-started
  tutorial). Anyone who learns its URL can call the refund tool until you destroy it. The tool
  moves no money, but do not leave the stand running.
- Removing the Gateway does not remove the policy engine; `destroy.mjs` removes both.

## If a call errors

- **HTTP 409 ConflictException:** adding or changing a temporal policy invalidates open
  sessions. The demo uses fresh session ids, so run it again.
- **Validation error about the session:** the engine has a temporal policy and the request had
  no `x-amzn-bedrock-agentcore-policy-session-id` header.
- **`agentcore add policy` rejects `session-budget.dw`:** see "What this does not show" below.

## What this shows, and what it does not

- It shows that a history rule is only as strong as the thing that keeps the history. Here the
  caller decides where one history ends and the next begins.
- On an unauthenticated Gateway (`authorizerType NONE`, used here) every caller who sends the
  same session id also shares one history; AWS calls temporal policy there "advisory only". An
  authenticated Gateway binds the session to the caller, which stops callers mixing histories,
  but a caller can still open a new session of their own. The reset in this demo works either way.
- It does not show a fix. A budget the caller cannot reset has to be kept outside the policy
  session, per identity: for example a counter that a Gateway interceptor reads and updates.
  That is a later demo.
- **Not yet run against AWS.** The provision, destroy and Gateway code was tested offline only,
  with stand-ins for the AWS and AgentCore CLIs and a local HTTP server. The `sum` policy follows
  the Dogwood guide's syntax but has not yet been accepted by a real policy engine. This note
  goes away after the first real run.
