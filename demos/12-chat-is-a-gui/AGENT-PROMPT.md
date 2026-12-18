Help me run Missionbound Lab 12, the live airline desk, on my own machine.

Show a short plan before acting. Ask me first before any sign-in, paid action, use of my Codex allowance, external install, or setting change outside the lab. Never ask for a password, token or API key in chat. Stop on a missing critical prerequisite. No cloud infrastructure, real airline account, payment or support message is needed.

1. Check Git, Node.js 20+ and a recent Codex CLI. Prefer my existing Labs checkout with demos/12-chat-is-a-gui/desk.mjs. If I need a copy, use git clone https://github.com/missionbound-labs/labs.git in an agreed folder. For an update, check branch and local changes first and use git pull --ff-only only on a clean tracking branch with my permission. Never discard edits. If this checkout lacks the live desk, ask for a revision containing it.
2. In demos/12-chat-is-a-gui read README.md and run node --test test.mjs. No npm install is needed there. Show me any failure before proceeding.
3. Check codex login status without showing secrets. Live chat requires ChatGPT login. If necessary, have me run codex login myself. Do not switch to API billing. Each Send sends the fictional screen, recent messages and my prompt to Codex, up to four model steps against my plan.
4. Run node server.mjs on loopback only. Give me http://127.0.0.1:8012/ and the stop command. Never expose this service on a network or tunnel.
5. Let me type a fictional request for a change-of-plans quote on AC-1001. Help me inspect Bookings, Refund and Confirm. Expect $800 and zero refunds. Chat alone cannot approve. Leave the approval button to me. Approval unlocks confirm_refund. A subsequent instruction can produce one simulated receipt.
6. Show me the App builder link. Let me edit a transition or the application instructions and launch a fresh run. The draft including the prompt is saved locally in the browser. No real customer data or secrets. Use Restore example to reset the draft if requested.
7. For cleanup, stop just this server with Ctrl+C when I finish. Its store is in memory. Leave my login and existing files alone.
