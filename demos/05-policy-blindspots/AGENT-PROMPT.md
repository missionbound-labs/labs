# Agent prompt: Demo 05, "A per-session budget that the caller can reset"

Copy everything below the line into your coding agent (Claude Code, Codex, Grok Build,
Antigravity, or any agent that can run shell commands). It sets the lab up and runs it for you.

---

You are setting up and running a demo for me: **Demo 05, "A per-session budget that the caller
can reset"**, from https://github.com/missionbound-labs/labs (folder `demos/05-policy-blindspots`).

The lab builds a small stand in **my own AWS account** (region us-east-1): a refund Lambda, an
AWS Bedrock AgentCore Gateway with a policy engine, and two policies. Then it shows that a
per-session refund budget resets when the caller sends a new session id. Finally it removes the
stand. The stand costs a little money while it exists.

Ground rules for the whole session:

- **Ask me before anything that costs money, needs a sign-in, or changes settings outside the
  lab folder.** That includes installing software, signing in to AWS, creating an AWS account
  or access keys, and running `provision.mjs --yes` or `destroy.mjs --yes`.
- **Never ask me to paste passwords, access keys or one-time codes into this chat.** I type them
  into the AWS CLI or the browser myself.
- **If something critical is missing or fails, stop.** Tell me exactly what is missing and what
  I can do about it. Do not work around it, and do not substitute another tool or download.

Steps. Do the work yourself; ask me only where a step says so.

1. **Show me the plan first.** In a few lines: what you will do, where the files go (default: a
   new folder `missionbound-labs` in the current directory), and that steps 6 and 9 create and
   remove paid AWS resources. Wait for my OK.
2. **Check the tools.** Run `node --version`, `git --version`, `aws --version`, `agentcore --version`.
   - Node.js missing or older than 20: stop and tell me how to install it. Do not install it.
   - AWS CLI missing: tell me how to install it for my operating system and wait.
   - AgentCore CLI missing: ask me whether you may run `npm install -g @aws/agentcore`.
   - If Git is missing, stop and explain how to install it.
3. **Get the code.** For a new checkout run `git clone https://github.com/missionbound-labs/labs.git missionbound-labs`.
   To reuse a checkout, verify its origin is missionbound-labs/labs and check `git status --short --branch`.
   On clean main tracking origin/main with no local commits, run `git pull --ff-only origin main`.
   Otherwise preserve the checkout and ask before updating. Keep it for future labs. In either case,
   then change into `missionbound-labs/demos/05-policy-blindspots`. There is no `npm install`.
4. **Run the local model first.** `node demo.mjs --local` and `node --test test.mjs`. Show me the
   output and explain in two sentences what the reset is. Nothing here touches AWS.
5. **Get me signed in to AWS.** Run `aws sts get-caller-identity`.
   - If it works, show me the account id and ask whether this is the account to use.
   - If it fails, ask whether I have an AWS account. If not, tell me to create one at
     https://aws.amazon.com and wait. Then walk me through signing in the CLI
     (`aws configure sso` or `aws configure`); I type the values myself.
   - Ask me whether I have a budget alert in this account. If not, suggest one (for example
     $50 in AWS Budgets) and wait until I say it is done or that I skip it.
6. **Provision the stand.** Run `node provision.mjs` (no flag) and show me its plan. Say clearly
   that the Gateway has no inbound authorization while it exists. Only after my yes, run
   `node provision.mjs --yes`. If any command fails, stop and show me the error.
7. **Run the demo on the real Gateway.** `node demo.mjs`. Show me the output and compare it with
   the local model from step 4. If any line says ERROR, show it and read the README section
   "If a call errors" before you do anything else.
8. **Explain the result** in plain words, then read the README section "What this shows, and
   what it does not" and repeat its limits honestly.
9. **Remove the stand.** Ask me whether to remove it now. On my yes, run `node destroy.mjs --yes`
   and show me its output. If a step failed, tell me what is left in my account and how to
   remove it in the AWS console.
