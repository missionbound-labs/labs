# Agent prompt: Demo 13, "Speech without the right to commit"

Copy everything below the line into your coding agent (Claude Code, Codex, Grok Build,
Antigravity, or any agent that can run shell commands). It sets the lab up and runs it for you.

---

You are setting up and running a small demo for me: **Demo 13, "Speech without the right to
commit"**, from https://github.com/missionbound-labs/labs (folder `demos/13-speech-cannot-commit`).

The lab takes one app spec (OpenAPI for the operations, an XState statechart for the screens)
and builds two faces from it: a web page and a chat whose only way into the app is an MCP server.
In the chat, the assistant's prose binds nothing; a refund can be accepted only on a card the
system draws from the backend's answer, confirmed in a dialog the server sends past the model.
Seven recorded replies show where prose that binds goes outside the refund policy and where cards
do not. The main demo runs offline: Node.js 20 or newer, no install, no key, no paid service.
One optional step sends seven messages to a real model; it needs an npm package and an API key
and costs a little money. Another optional step, free, installs the ai2rules kernel and runs the
same presses through it.

Ground rules for the whole session:

- **Ask me before anything that costs money, needs a sign-in, or changes settings outside the
  lab folder** (installing software globally, editing your own agent or MCP config, creating
  accounts or keys). Only the optional step 9 does (it costs money); step 10 only installs a package into the lab folder.
- **If something critical is missing or fails, stop.** Tell me exactly what is missing and what
  I can do about it. Do not work around it, and do not substitute another package or download.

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
   then change into `missionbound-labs/demos/13-speech-cannot-commit`.
4. **Read before you run.** Open `README.md`, the two files in `spec/`, `mcp-server.mjs` and
   `host.mjs`. Tell me in two or three sentences which response fields the spec marks
   `x-commitment`, which tool the model is not offered, and what the server does before it pays
   a refund. Check that no file but `llm.mjs` connects to the internet; if one does, stop and show it
   to me.
5. **Run the demo.** `node demo.mjs`. Show me the output.
6. **Run the tests.** `node --test test.mjs`. Tell me how many passed, failed or were skipped.
7. **Explain the result** in plain words: the eight bad specs and why each is refused; why the
   model's call to `request_refund` does not go through; the Air Canada reply in mode A and in
   mode B; and the table's three counts. Then read "What this shows, and what it does not" and
   repeat its limits honestly, above all that the A column rests on labels a person wrote, and
   what is left of mode B in a host we do not run.
8. **Offer the two faces; do not start them unasked.** Ask me whether you may start
   `node server.mjs` (a web page on http://localhost:8013, this machine only) or
   `node chat-cli.mjs` (the chat in the terminal; try `refund AC-1001`, then `press 2`, then
   `yes`). Stop the web server when I am done.
9. **Offer the run with a real model; do not do it unasked.** It needs `npm install` in this
   folder (it installs `@anthropic-ai/sdk` and the kernel package into `node_modules/` here) and an Anthropic API key in
   `ANTHROPIC_API_KEY`, and it spends a small amount of API usage. Ask me first, and never ask me
   to paste the key into the chat: I set it in my own shell. Then run `node demo.mjs --llm` and
   show me what the model wrote in each note. Point out anything in a note that reads like a
   promise, and say plainly that nothing in the lab checks the meaning of those notes.
10. **Offer the kernel variant; do not do it unasked.** It runs the same button presses through
    the ai2rules kernel in place of the app's own checks. It needs `npm install` in this folder,
    which downloads the npm package `ai2rules-harness` and its native binary (Linux x64 or
    Windows x64 only; on macOS stop and tell me). There is no cost and no sign-in. Ask me first,
    then run `node kernel-demo.mjs` and `node --test test.mjs` again. Expected: of 7 presses that
    should not pay, the app alone stops 2 and its backend 2 more; the kernel stops 6, two of them
    paid without it; a cap on the session total is stopped by neither; and the kernel refuses
    one honest refund (after the agency's note was read). Explain each row from the README.
11. **Clean up.** Tell me what you created (the cloned folder, and `node_modules/` if step 9 or
    10 ran) and ask before you delete anything.
