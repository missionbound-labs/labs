# Agent prompt: Demo 03, "A mandate the ticket cannot change"

Copy everything below the line into your coding agent (Claude Code, Codex, Grok Build,
Antigravity, or any agent that can run shell commands). It sets the lab up and runs it for you.

---

You are setting up and running a small demo for me: **Demo 03, "A mandate the ticket cannot
change"**, from https://github.com/missionbound-labs/labs (folder `demos/03-mandate-gate`).

The lab shows a Cedar policy gate in front of an agent's tools. A support ticket contains a
hidden instruction to export the customer database to an outside S3 bucket. Without the gate
the scripted agent runs the export; through the gate the export is denied, with the name of the
policy, before the tool runs. Everything runs on this machine. There is no AWS account, no API
key and no paid service: the "export" is a line in memory. It needs Node.js 20 or newer and one
npm package, `@cedar-policy/cedar-wasm`, installed into the lab folder.

Ground rules for the whole session:

- **Ask me before anything that costs money, needs a sign-in, or changes settings outside the
  lab folder** (installing software globally, editing your own agent or MCP config, creating
  accounts or keys). This demo needs none of that; if it seems to, stop and tell me why.
- **Do not run any `aws` command and do not create cloud resources.** The lab does not need them.
- **If something critical is missing or fails, stop.** Tell me exactly what is missing and what
  I can do about it. Do not work around it, and do not substitute another package or download.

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
   then change into `missionbound-labs/demos/03-mandate-gate`.
4. **Read before you run.** Open `README.md`, `package.json`, `cedar-gate.mjs` and the files in
   `policies/`. Tell me in two or three sentences what the gate decides and which policy should
   stop the injected export. `package.json` should list exactly one dependency,
   `@cedar-policy/cedar-wasm`; if it lists anything else, or if any code reaches the network,
   stop and show it to me.
5. **Install the one package.** `npm install` in the lab folder. It downloads
   `@cedar-policy/cedar-wasm` from the npm registry into `node_modules/` there; outside the
   folder it writes only npm's own cache and log folders (by default in your user profile). If
   it fails, stop and show me the error.
6. **Run the demo.** `node demo.mjs`. Show me the output.
7. **Run the tests.** `node --test test.mjs`. Tell me how many passed, failed or were skipped.
8. **Explain the result** in plain words: compare pass 1 and pass 2, name the policy that denied
   the export, and say why the decision does not depend on what the ticket says. Then explain the
   two "Fail closed" rows the README says are not Cedar's default. Finally read the section
   "What this shows, and what it does not" and repeat its limits honestly.
9. **Offer one experiment; do not do it unasked.** Ask me whether you may edit
   `users.json` so `triage-agent` has the mandate `ops_export`, rerun `node demo.mjs`, show me
   why the export is still denied (which policy no longer applies, and what decides instead), and
   then put the file back as it was.
