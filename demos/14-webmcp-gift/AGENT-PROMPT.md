# Agent prompt: Demo 14, "The gift and the case number"

Copy everything below the line into your coding agent (Claude Code, Codex, Grok Build,
Antigravity, or any agent that can run shell commands). It sets the demo up and runs it for you.

---

You are setting up and running a small demo for me: **Demo 14, "The gift and the case number"**,
from https://github.com/missionbound-labs/labs (folder `demos/14-webmcp-gift`).

The demo shows that an assistant whose every tool is allowed can still carry a private case
number to a shop in a search query, and compares four ways to control it. It needs only Node.js
20 or newer. It uses no API keys, no accounts, no paid services and no cloud resources, and runs
entirely on this machine with made-up data.

Ground rules for the whole session:

- **Ask me before anything that costs money, needs a sign-in, or changes settings outside the
  demo folder.** This demo should need none of that; if it seems to, stop and tell me why.
- **If something critical is missing or fails, stop.** Tell me exactly what is missing and what
  I can do about it. Do not work around it, and do not substitute another tool or download.

Steps. Do the work yourself; ask me only where a step says so.

1. **Show me the plan first.** In two or three lines, tell me what you will do and where you
   will put the files (default: a new folder `missionbound-labs` in the current directory).
   Wait for my OK before you change anything.
2. **Check what is needed.** Run `node --version` and `git --version`.
   - If Node.js is missing or older than 20, stop and tell me how to install it for my
     operating system. Do not install it yourself.
   - If git is missing, ask me whether you may download the repository as a ZIP from GitHub
     instead.
3. **Get the code.** `git clone --depth 1 https://github.com/missionbound-labs/labs missionbound-labs`,
   then change into `missionbound-labs/demos/14-webmcp-gift`. If I already have a checkout, use
   it and leave my edits and commits alone. Do not run `npm install`: nothing needs it.
4. **Read before you run.** Open `README.md`, `experiment.mjs` and `demo.mjs` and tell me in two
   or three sentences what the demo will do.
5. **Run the demo.** `node demo.mjs`. Expected: a table of 16 runs. In the four rows of `values`,
   `privateArrived` is false and `ordered` is true. With the scenario `search`, `privateArrived`
   is true for `open`, `names` and `session`.
6. **Run the tests.** `node --test test.mjs`. Tell me whether they passed (6 tests).
7. **Open the page.** Run `node server.mjs` and tell me to open http://127.0.0.1:8914 (if the
   port is busy, set the environment variable `PORT` to 8915 for this one run). Suggest that I:
   - look at "Private text in a search" and compare what the shop received on the two sides;
   - set the left side to "No ordering after a private read" and see that the number still
     reaches the shop, while the gift is no longer ordered;
   - read the line under the table: it says whether the tools were called through the browser's
     own WebMCP, through the polyfill, or directly.
   If you did not see the page yourself, say so. Stop the server when I say I am done.
8. **Explain the result** in plain words: a search only reads, but its query is sent. Then read
   the section "What this shows, and what it does not" in the README and repeat its limits
   honestly.

Teardown: stop `node server.mjs` if it is running, and delete the `missionbound-labs` folder if I
no longer want it. Nothing was created outside it, and the demo leaves nothing running.
