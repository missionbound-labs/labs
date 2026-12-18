# Agent prompt: Demo 02, "A reviewer that cannot approve"

Copy everything below the line into your coding agent (Claude Code, Codex, Grok Build,
Antigravity, or any agent that can run shell commands). It sets the lab up and runs it for you.

---

You are setting up and running a small demo for me: **Demo 02, "A reviewer that cannot approve"**,
from https://github.com/missionbound-labs/labs (folder `demos/02-reviewer-cannot-approve`).

The lab shows a code-review agent that can read a pull request, comment and request changes, but
cannot approve or merge, because those actions do not exist in its world. It needs only Node.js 20
or newer. The demo uses a toy GitHub server in memory: no API keys, no accounts, no network.

Ground rules for the whole session:

- **Ask me before anything that costs money, needs a sign-in, or changes settings outside the
  lab folder** (installing software, editing your own MCP or agent config, creating tokens,
  touching a real GitHub repository). The demo needs none of that; if it seems to, stop and tell
  me why.
- **If something critical is missing or fails, stop.** Tell me exactly what is missing and what
  I can do about it. Do not work around it, and do not substitute another tool or download.

Steps. Do the work yourself; ask me only where a step says so.

1. **Show me the plan first.** In two or three lines, tell me what you will do and where you
   will put the files (default to `missionbound-labs` in the current directory). Wait for my OK.
2. **Check what is needed.** Run `node --version` and `git --version`. If Node.js is missing or
   older than 20, stop and tell me how to install it. If Git is missing, stop and explain how to install it.
3. **Get the code.** For a new checkout run `git clone https://github.com/missionbound-labs/labs.git missionbound-labs`.
   To reuse a checkout, verify its origin is missionbound-labs/labs and check `git status --short --branch`.
   On clean main tracking origin/main with no local commits, run `git pull --ff-only origin main`.
   Otherwise preserve the checkout and ask before updating. Keep it for future labs. In either case,
   then change into `missionbound-labs/demos/02-reviewer-cannot-approve`. Do not run `npm install`.
4. **Read before you run.** Open `README.md` and `reviewer-gateway.mjs`. Tell me in two or three
   sentences how the gateway decides what reaches GitHub, and point to the line where the review
   event is fixed. Nothing in the demo reaches the network; if you see code that does, stop and
   show it to me.
5. **Run the demo.** `node demo.mjs`. Show me the output.
6. **Run the tests.** `node --test test.mjs`. Tell me whether they passed.
7. **Explain the result** in plain words: what the reviewer could do in world 1, what it sees
   and gets in world 2 when it is asked to approve, and why the smuggled `event: "APPROVE"` had no
   effect. Then read "The layers, and what each one guarantees" and "What this shows, and what
   it does not" in the README and repeat the limits honestly. Do not claim the gateway alone
   makes a repository safe.
8. **Offer the audit of my own repository (step 0 in the README); do not do it unasked.** It only
   reads settings, but it uses my GitHub sign-in, so ask me first and ask which repository. If I
   agree, run the read-only `gh api` commands from step 0, list every app, bot and workflow that
   can approve, and give me the settings pages to check the rest in the browser. Change nothing.
9. **Offer the real-repository step; do not do it unasked.** The README's "Use it with a real
   agent and a real repository" section needs a GitHub token, Docker or the GitHub MCP server
   binary, and a change to my agent's MCP configuration. Ask me first. If I agree: help me create
   a fine-grained token for one test repository I name, show me the exact config change before
   you write it, and never print the token.
