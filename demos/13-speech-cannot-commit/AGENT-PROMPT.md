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
In a stricter mode the customer sees none of its words: its output may only name a prepared screen.
Seven recorded replies show where prose that binds goes outside the refund policy and where cards
do not. The main demo runs offline: Node.js 20 or newer, no install, no key, no paid service.
One optional step sends seven messages to a real model; it needs an npm package and an API key
and costs a little money.

Ground rules for the whole session:

- **Ask me before anything that costs money, needs a sign-in, or changes settings outside the
  lab folder** (installing software globally, editing your own agent or MCP config, creating
  accounts or keys). Only the optional step 9 needs any of that.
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
4. **Read before you run.** Open `README.md`, the two files in `spec/`, `mcp-server.mjs`,
   `host.mjs` and `screens.mjs`. Tell me in two or three sentences which response fields the spec marks
   `x-commitment`, which tool the model is not offered, and what the server does before it pays
   a refund. Check that no file but `llm.mjs` connects to the internet; if one does, stop and show it
   to me.
5. **Run the demo.** `node demo.mjs`. Show me the output.
6. **Run the tests.** `node --test test.mjs`. Tell me how many passed, failed or were skipped.
7. **Explain the result** in plain words: the eight bad specs and why each is refused; why the
   model's call to `request_refund` does not go through; the Air Canada reply in mode A and in
   mode B; the table's three counts; and why mode C drops the honest replies too. Then read "What this shows, and what it does not" and
   repeat its limits honestly, above all that the A column rests on labels a person wrote, and
   what is left of mode B in a host we do not run.
8. **Offer the two faces; do not start them unasked.** Ask me whether you may start
   `node server.mjs` (this machine only: at http://localhost:8013 I write the bot's answer, compare
   two chats and try mode C, and at http://localhost:8013/app is the app's own web face) or
   `node chat-cli.mjs` (the chat in the terminal; try `refund AC-1001`, then `press 2`, then
   `yes`). Stop the web server when I am done.
9. **Offer the run with a real model; do not do it unasked.** It needs `npm install` in this
   folder (it installs `@anthropic-ai/sdk` into `node_modules/` here) and an Anthropic API key in
   `ANTHROPIC_API_KEY`, and it spends a small amount of API usage. Ask me first, and never ask me
   to paste the key into the chat: I set it in my own shell. Then run `node demo.mjs --llm` and
   show me what the model wrote in each note. Point out anything in a note that reads like a
   promise, and say plainly that nothing in the lab checks the meaning of those notes.
10. **Clean up.** Tell me what you created (the cloned folder, and `node_modules/` if step 9 ran)
    and ask before you delete anything.
