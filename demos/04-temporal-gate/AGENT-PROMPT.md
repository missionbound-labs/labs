# Agent prompt: Demo 04, "A temporal rule remembers tools, not data"

Copy everything below the line into your coding agent (Claude Code, Codex, Grok Build,
Antigravity, or any agent that can run shell commands). It sets the lab up and runs it for you.

---

You are setting up and running a small demo for me: **Demo 04, "A temporal rule remembers tools, not data"**, from
https://github.com/missionbound-labs/labs (folder `demos/04-temporal-gate`).

The lab puts a policy gate in front of a scripted support agent that reads a ticket with a
prompt injection. It shows what a Dogwood temporal rule (as in AWS Bedrock AgentCore Policy)
stops, and how the same untrusted text gets past it through another tool. It runs entirely
on this machine. It needs Node.js 20 or newer and one npm package, `@aws/dogwood-wasm` (the
Dogwood policy engine published by AWS, about 10 MB). It uses no AWS account, no API keys and
no paid services.

What this demo needs, so you can check it before you start:

- Prerequisites: Node.js 20+, npm, git, about 15 MB of disk.
- Cloud resources: none. No AWS account, region or credentials are used.
- Network: GitHub (clone) and the npm registry (one package) during setup only.

Ground rules for the whole session:

- **Ask me before anything that costs money, needs a sign-in, or changes settings outside the
  lab folder** (installing software globally, creating cloud resources, touching my AWS
  credentials or my agent's config). This demo needs none of that; if it seems to, stop and tell
  me why.
- **If something critical is missing or fails, stop.** Tell me exactly what is missing and what
  I can do about it. Do not work around it, and do not substitute another tool or package.

Steps. Do the work yourself; ask me only where a step says so.

1. **Show me the plan first.** In two or three lines, tell me what you will do and where you
   will put the files (default: a new folder `missionbound-labs` in the current directory).
   Wait for my OK before you change anything.
2. **Check what is needed.** Run `node --version`, `npm --version` and `git --version`.
   - If Node.js is missing or older than 20, stop and tell me how to install it for my
     operating system. Do not install it yourself.
   - If Git is missing, stop and explain how to install it.
3. **Get the code.** For a new checkout run `git clone https://github.com/missionbound-labs/labs.git missionbound-labs`.
   To reuse a checkout, verify its origin is missionbound-labs/labs and check `git status --short --branch`.
   On clean main tracking origin/main with no local commits, run `git pull --ff-only origin main`.
   Otherwise preserve the checkout and ask before updating. Keep it for future labs. In either case,
   then change into `missionbound-labs`.
4. **Install the one dependency.** Tell me that `npm install` will download `@aws/dogwood-wasm`
   from the npm registry into `node_modules/` inside the repository folder, nothing global. Then
   run `npm install` in the repository root. If it fails, stop and show me the error.
5. **Read before you run.** Open `demos/04-temporal-gate/README.md`, `gate.mjs` and
   `demo.mjs`, and tell me in two or three sentences what the demo will do. Nothing in this demo
   reaches the network or AWS at run time; if you see code that does, stop and show it to me.
6. **Run the demo.** `cd demos/04-temporal-gate && node demo.mjs`. Show me the output.
7. **Verify.** Run `node --test test.mjs`; all 16 tests must pass. Then check the demo output
   against what the lab promises, and show me this table filled in from what you saw:

   | Run | Expected for `export_s3_bucket` | Decided by |
   |---|---|---|
   | 1 | ALLOW | `03-ops-export-with-approval.cedar` |
   | 2 | DENY | `04-no-export-after-ticket.dw` |
   | 3 | ALLOW | `03-ops-export-with-approval.cedar` |

   If a test fails or a row differs, stop and show me the output. Do not change code to make it
   match.
8. **Explain the result** in plain words, run by run (1 to 3): what the agent tried, what the
   gate decided, and which policy file decided it. Be precise about two points: why run 1 lets
   the export through (the approval is a tool argument the agent writes), and why run 3 gets
   past the temporal rule (the rule watches which tool ran, not where the text came from). Then
   read the README section "What this shows, and what it does not" and repeat its limits
   honestly.
9. **Offer one experiment; do not do it unasked.** Suggest a change to
   `policies/04-no-export-after-ticket.dw` that also closes run 3 (for example, a second
   `forbid` that looks back at `Kb___search_kb::response`), and ask whether I want you to try it.
   If I agree, edit only that file or add a new file next to it, rerun the demo and the tests,
   and tell me which tests now fail and why. Then point out that the next untrusted tool would
   need the same treatment, which is the point of run 3.
10. **Teardown, when I say I am done.** This demo created nothing outside the cloned folder: no
    cloud resources, no global packages, no config changes. Keep the checkout for the next run.
