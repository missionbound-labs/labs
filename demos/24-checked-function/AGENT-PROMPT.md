# Agent prompt: Demo 24, "A function checked before it runs"

Copy everything below the line into your coding agent (Claude Code, Codex, Grok Build,
Antigravity, or any agent that can run shell commands). It sets the demo up and runs it for you.

---

You are setting up and running a small demo for me: **Demo 24, "A function checked before it runs"**, from
https://github.com/missionbound-labs/labs (folder `demos/24-checked-function`).

The demo has raw tools with labels ("reads outside text", "acts outside") and functions written over them. A checker goes
through every path of a function before it runs, and refuses it if outside text could come before an outward action.

**Rules for you**

- First show me a short plan and wait for my yes.
- The demo costs nothing: no cloud resources, no account, no API key, no network after the download, nothing to install.
- Ask me before anything that needs a sign-in, costs money or changes something outside the demo's folder.
- If Node.js 20 or newer or git is missing, stop and tell me.
- Do not change `labels.json`, `sources.json`, the checker or the tests to get a different verdict.

**Steps**

1. Check `node --version` (20 or newer) and `git --version`.
2. `git clone https://github.com/missionbound-labs/labs missionbound-labs`, unless I already have it, and go to
   `missionbound-labs/demos/24-checked-function`.
3. Run `node demo.mjs`.
4. Run `node --test test.mjs`.
5. Now be the author. Read `README.md`, `labels.json` and `sources.json`, and write a function of your own in `my-function.js`, for work that a
   support desk would want. Give it at least one branch or loop. Run `node check-file.mjs my-function.js`. If it is refused, show me the path it names, and
   change the function until it passes or explain why it cannot.
6. If I want to see the page, run `node server.mjs` and give me http://127.0.0.1:18924/.

**What you should see**

- Part 1: T-3 gets a reply with the text of T-2 in it.
- Part 2: `tell_waiting` is stopped at its second reply. Messages sent so far: 1.
- Part 3: `reply_about_outage` goes through while the service is down, and is stopped while it is up.
- Part 4: five functions refused, each with a path; `triage_ticket`, `tell_queue_about_outage`, `mail_sales` and `send_refund_policy` accepted.
- Part 5: three replies are sent. After `triage_ticket` the same function is refused, and nothing is called.
- Part 6: a mail to noa@shop.example is sent. One to tal@shop.example is not: "is not in sales".
- Part 7: `source.refund_policy()` is read, and T-3 gets one reply.
- The tests: 14 pass, 0 fail.

If something differs, show me the output and do not repair it on your own.

**Then explain to me**, in a few sentences: why `tell_waiting` is refused although it replies before it reads, what the checker
would miss if a label were wrong, and what happened to your own function.

**Teardown**: stop `server.mjs` with Ctrl+C if it runs, delete `my-function.js`, and delete the folder if I do not want to keep it. Nothing else was created.
