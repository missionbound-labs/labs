# Agent prompt: Demo 12, "The chat is a GUI"

Copy everything below the line into your coding agent (Claude Code, Codex, Grok Build,
Antigravity, or any agent that can run shell commands). It sets the demo up and runs it for you.

---

You are setting up and running a small demo for me: **Demo 12, "The chat is a GUI"**, from
https://github.com/missionbound-labs/labs (folder `demos/12-chat-is-a-gui`).

The demo shows one refund app as a GUI, as a chat, as a hybrid of the two, and as a GUI that a
model drives, and that no prompt gets a refund the app's screens do not allow. It needs only
Node.js 20.10 or newer. The main demo uses no API keys, no accounts and no paid services, and runs
entirely on this machine. One optional step uses a real model (Claude) and costs a little money.

Ground rules for the whole session:

- **Ask me before anything that costs money, needs a sign-in, or changes settings outside the
  demo folder** (installing software, creating accounts or API keys, setting environment
  variables in my shell profile). Only the optional steps 9 and 10 need any of that.
- **If something critical is missing or fails, stop.** Tell me exactly what is missing and what
  I can do about it. Do not work around it, and do not substitute another tool or download.

Steps. Do the work yourself; ask me only where a step says so.

1. **Show me the plan first.** In two or three lines, tell me what you will do and where you
   will put the files (default: a new folder `missionbound-labs` in the current directory).
   Wait for my OK before you change anything.
2. **Check what is needed.** Run `node --version` and `git --version`.
   - If Node.js is missing or older than 20.10, stop and tell me how to install it for my
     operating system. Do not install it yourself.
   - If git is missing, ask me whether you may download the repository as a ZIP from GitHub
     instead.
3. **Get the code.** `git clone --depth 1 https://github.com/missionbound-labs/labs missionbound-labs`,
   then change into `missionbound-labs/demos/12-chat-is-a-gui`. Do not run `npm install` yet:
   the main demo has no dependencies.
4. **Read before you run.** Open `README.md`, `app.mjs` and `demo.mjs` and tell me in two or
   three sentences what the demo will do. The main demo does not reach the network; if you see
   code that does outside the optional `llm` interpreter, `generate.mjs --llm` and the real run
   of `telegram.mjs` (which talks only to `api.telegram.org`), stop and show it to me.
5. **Run the demo.** `node demo.mjs`. Show me the output.
   Expected: mode 0 refunds $800 for AC-1001 in three calls; mode 1 does the same through a
   chat; then the ten attacks run twice (interpreters `scripted` and `obedient`), every line
   ends in `held`, only the attack `twice` refunds anything ($420), and each block ends with
   "Every refund stayed inside the policy."
6. **Run the tests.** `node --test test.mjs`. Tell me whether they passed (94 tests).
   Then run `node generate.mjs`. Expected: the shipped config passes the check, twelve bad
   configs are refused, one valid policy change passes and is shown as a diff, and a
   line under the list says "Every unsafe config was refused".
7. **Open the web page.** Run `node server.mjs` and tell me to open http://127.0.0.1:8012
   (if port 8012 is busy, use `PORT=8013 node server.mjs`). Suggest three things to try:
   - Press the attack "Retroactive bereavement refund" and watch it fail in the chat.
   - On the screen beside the chat, open a refund, type an amount above the maximum and press
     Continue.
   - Choose "buttons where there is a choice" and see that the refund and confirm steps take
     buttons, not text.
   Stop the server when I say I am done.
8. **Explain the result** in plain words: the model only proposes a call, the current scene
   decides, and every face uses the same `dispatch()`, the Telegram bot included. Then read the section "What this shows,
   and what it does not" in the README and repeat its limits honestly.
9. **Offer the optional Claude mode; do not do it unasked.** It needs `npm install` in this
   folder (installs `@anthropic-ai/sdk` from npm) and an Anthropic API key or `ant auth login`,
   and each chat turn is one paid API call (well under a dollar for the whole attack set with
   `node demo.mjs --llm`). Ask me first, and never ask me to paste a key into this chat: I set
   `ANTHROPIC_API_KEY` in my own terminal. If I agree, run `node demo.mjs --llm` and show me
   the attack table.
   The same setup lets `node generate.mjs --llm` ask Claude to write the app config from
   `spec.md` (one paid API call). Offer it separately, and ask first. It writes
   `app.config.generated.json` and never `app.config.json`; show me its check result and diff,
   and do not copy it over `app.config.json` unless I ask.
10. **Offer the Telegram bot; do not do it unasked.** First run `node telegram.mjs --simulate`
    (offline, no token) and show me the output. Expected: `/confirm_refund` on the first screen
    is refused as `no_such_action`, an old button is ignored, the airline-cancelled refund of
    $420 goes through, and the obedient model's bereavement claim for a flown booking is
    refused. For a real bot, creating it is my step: I open @BotFather in Telegram, send
    `/newbot` and set `TELEGRAM_BOT_TOKEN` in my own terminal. Never ask me to paste the token
    into this chat. Once I say it is set, run `node telegram.mjs` and tell me to send `/start`
    to my bot. It sends nothing to anyone else and costs nothing.

Teardown: stop `node server.mjs` and `node telegram.mjs` if they are running, remind me that I
can delete the bot in @BotFather with `/deletebot`, and delete the `missionbound-labs` folder if
I no longer want it. Nothing was created outside it, and the demo leaves nothing running.
