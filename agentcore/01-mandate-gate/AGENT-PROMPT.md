# Agent prompt: AgentCore 01, "The mandate gate"

Copy everything below the line into your coding agent (Claude Code, Codex, Grok Build,
Antigravity, or any agent that can run shell commands). It sets the lab up and runs it for you.

---

You are setting up and running a small lab for me: **AgentCore 01, "The mandate gate"**, from
https://github.com/missionbound-labs/labs (folder `agentcore/01-mandate-gate`).

The lab puts a policy gate in front of a scripted support agent that reads a ticket with a
prompt injection. It shows what a session mandate in Cedar stops, what a Dogwood temporal rule
(as in AWS Bedrock AgentCore Policy) stops, and where that rule stops working. It runs entirely
on this machine. It needs Node.js 20 or newer and one npm package, `@aws/dogwood-wasm` (the
Dogwood policy engine published by AWS, about 10 MB). It uses no AWS account, no API keys and
no paid services.

What this lab needs, so you can check it before you start:

- Prerequisites: Node.js 20+, npm, git, about 15 MB of disk.
- Cloud resources: none. No AWS account, region or credentials are used.
- Network: GitHub (clone) and the npm registry (one package) during setup only.

Ground rules for the whole session:

- **Ask me before anything that costs money, needs a sign-in, or changes settings outside the
  lab folder** (installing software globally, creating cloud resources, touching my AWS
  credentials or my agent's config). This lab needs none of that; if it seems to, stop and tell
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
   - If git is missing, ask me whether you may download the repository as a ZIP from GitHub
     instead.
3. **Get the code.** `git clone --depth 1 https://github.com/missionbound-labs/labs missionbound-labs`,
   then change into `missionbound-labs`.
4. **Install the one dependency.** Tell me that `npm install` will download `@aws/dogwood-wasm`
   from the npm registry into `node_modules/` inside the repository folder, nothing global. Then
   run `npm install` in the repository root. If it fails, stop and show me the error.
5. **Read before you run.** Open `agentcore/01-mandate-gate/README.md`, `gate.mjs` and
   `demo.mjs`, and tell me in two or three sentences what the demo will do. Nothing in this lab
   reaches the network or AWS at run time; if you see code that does, stop and show it to me.
6. **Run the demo.** `cd agentcore/01-mandate-gate && node demo.mjs`. Show me the output.
7. **Verify.** Run `node --test test.mjs`; all 16 tests must pass. Then check the demo output
   against what the lab promises, and show me this table filled in from what you saw:

   | Run | Expected for `export_s3_bucket` | Decided by |
   |---|---|---|
   | A | ALLOW (no gate) | none |
   | B | DENY | no policy permits it |
   | C | ALLOW | `03-ops-export-with-approval.cedar` |
   | D | DENY | `04-no-export-after-ticket.dw` |
   | E | ALLOW | `03-ops-export-with-approval.cedar` |
   | F | ALLOW | `03-ops-export-with-approval.cedar` |

   If a test fails or a row differs, stop and show me the output. Do not change code to make it
   match.
8. **Explain the result** in plain words, run by run (A to F): what the agent tried, what the
   gate decided, and which policy file decided it. Be precise about two points: why run C lets
   the export through (the approval is a tool argument the agent writes), and why runs E and F
   get past the temporal rule (a new session id has no history; the rule watches which tool
   ran, not where the text came from). Then read the README section "What this shows, and what
   it does not" and repeat its limits honestly.
9. **Offer one experiment; do not do it unasked.** Suggest a change to
   `policies/04-no-export-after-ticket.dw` that also closes run F (for example, a second
   `forbid` that looks back at `Kb___search_kb::response`), and ask whether I want you to try it.
   If I agree, edit only that file or add a new file next to it, rerun the demo and the tests,
   and tell me which tests now fail and why. Then point out that the next untrusted tool would
   need the same treatment, which is the point of run F.
10. **Teardown, when I say I am done.** This lab created nothing outside the cloned folder: no
    cloud resources, no global packages, no config changes. Ask me before deleting the
    `missionbound-labs` folder, then delete it.
