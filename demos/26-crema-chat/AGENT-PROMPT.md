# Set up Demo 26 • Crema with a chat

Show me your plan first. Ask before any cost, sign-in, installation or change outside the demo folder.
If something critical is missing, stop and explain it.

- **Prerequisites:** a checkout of Mission Bound Labs with `demos/26-crema-chat`, Node.js 22+, npm, a browser with WebGL 2, and a free loopback port 8026. The chat also needs Codex CLI signed in with ChatGPT. No cloud resources and no API key.
- **Cost:** none without the chat. A typed order uses my ChatGPT plan: one request to read it and up to ten to make it.
- **Install:** explain that `npm ci --ignore-scripts` at the repository root installs the packages of all demos, get my approval and run it. If Codex CLI is missing, or `codex login status` does not say "Logged in using ChatGPT", tell me and let me install it or sign in myself. Never ask for keys, tokens or codes.
- **Check without a model:** in the demo folder run `node --test test.mjs` and `node demo.mjs`. Expect passing tests, a cup of 180 ml with strength 3 and oat milk, a refused half litre, and a stubborn model whose ten wishes brew nothing.
- **Run:** from the root start `npm run lab:26` and open http://127.0.0.1:8026 for me. Keep it on this computer: no tunnel, no other host.
- **Verify:** choose Algorithm and press Place order: the machine makes a coffee with no model. Then ask me before you use the chat. Send "Something big and strong, but I don't drink cow's milk". Expect a table with what the model understood, then moves with a reason each. Send "Half a litre of espresso with almond milk and a shot of whiskey". Expect three refusals and no coffee.
- **Explain:** show me the list of actions beside each wish, and why `brew` is missing until the settings match.
- **Teardown:** stop only this server with Ctrl+C. The simulation is in memory. Nothing else was created.
