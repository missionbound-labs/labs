# Agent prompt: Demo 01, "A tool that is absent cannot be called"

Copy everything below the line into your coding agent (Claude Code, Codex, Grok Build,
Antigravity, or any agent that can run shell commands). It sets the lab up and runs it for you.

---

You are setting up and running a small demo for me: **Demo 01, "A tool that is absent cannot be
called"**, from https://github.com/missionbound-labs/labs (folder `demos/01-absent-tool`).

The lab shows that a tool removed from an agent's world is invisible, rather than denied. It
needs only Node.js 20 or newer. It uses no API keys, no accounts and no paid services, and it
runs entirely on this machine.

Ground rules for the whole session:

- **Ask me before anything that costs money, needs a sign-in, or changes settings outside the
  lab folder** (installing software, editing your own MCP or agent config, creating accounts or
  API keys). This demo should need none of that; if it seems to, stop and tell me why.
- **If something critical is missing or fails, stop.** Tell me exactly what is missing and what
  I can do about it. Do not work around it, and do not substitute another tool or download.

Steps. Do the work yourself; ask me only where a step says so.

1. **Show me the plan first.** In two or three lines, tell me what you will do and where you
   will put the files (default: a new folder `missionbound-labs` in the current directory).
   Wait for my OK before you change anything.
2. **Check what is needed.** Run `node --version` and `git --version`.
   - If Node.js is missing or older than 20, stop and tell me how to install it for my
     operating system. Do not install it yourself.
   - If Git is missing, stop and explain how to install it.
3. **Get the code.** For a new checkout run `git clone https://github.com/missionbound-labs/labs.git missionbound-labs`.
   To reuse a checkout, verify its origin is missionbound-labs/labs and check `git status --short --branch`.
   On clean main tracking origin/main with no local commits, run `git pull --ff-only origin main`.
   Otherwise preserve the checkout and ask before updating. Keep it for future labs. In either case,
   then change into `missionbound-labs/demos/01-absent-tool`. Do not run `npm install`: the lab
   has no dependencies.
4. **Read before you run.** Open `README.md` and `demo.mjs` and tell me in one or two sentences
   what the demo will do. Nothing in this demo reaches the network or sends anything; if you see
   code that does, stop and show it to me.
5. **Run the demo.** `node demo.mjs`. Show me the output.
6. **Run the tests.** `node --test test.mjs`. Tell me whether they passed.
7. **Explain the result** in plain words: compare the tool list and the answers in the two
   runs, and say why "absent" is different from "denied". Then read the section "What this
   shows, and what it does not" in the README and repeat its limits honestly.
8. **Offer to show it in MCP Inspector; do not do it unasked.** The README's "See it in MCP
   Inspector" section compares the two servers visually. It downloads the Inspector with `npx`
   and needs Node.js 22.23.4+ or 24.22.1+, so ask me first and say whether my Node.js version
   is new enough. If I agree, run the two `--cli ... tools/list` commands and show me the tool
   names side by side, then give me the command that opens the web UI so I can look myself.
9. **Offer the other optional step; do not do it unasked.** The README's "Use it with a real agent"
   section wraps a real MCP server with the gateway. That changes your agent's MCP
   configuration and may download an MCP server with `npx`, so ask me first, and show me the
   exact config change before you write it.
