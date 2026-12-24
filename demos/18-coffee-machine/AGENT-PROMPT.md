# Set up Demo 18 • Crema

Show me your plan first. Ask before any cost, sign-in or changes outside the demo directory,
including root dependency installation. If a critical prerequisite is missing, stop and explain it.

- Use a local checkout of Mission Bound Labs containing `demos/18-coffee-machine`. Check Node.js 22+, npm, WebGL 2, JSON module support and availability of loopback port 8018. No cloud resources, model, credentials, Sculta installation or paid services are needed for the default run.
- From the demo folder run `node --test test.mjs` and `node demo.mjs`. Expect passing tests and a full cup with 80 ml, strength 3, 70 ml of water and 11 g of beans left.
- From the repository root, use the existing dependencies if installed. Otherwise explain that `npm ci` rebuilds the workspace dependencies, get my approval and run it. Start `npm run lab:18`. Open http://127.0.0.1:8018/ and keep the server local.
- For a website readiness check, use `npm run lab:18 -- --connect` on 127.0.0.1:8518. For same-tab orders, explain that the production origin can start orders on my subscription while the helper runs, ask first, then use `npm run lab:18 -- --connect --orders`. Let me confirm my recipe on the website. Stop with Ctrl+C.
- Check that the machine appears. Select Algorithm, turn the machine on manually and compare the two drink previews. Press Place order in the agent panel. Look for a completed 80 ml strong drink and the automatic return of control. Show me Under the hood and explain why a full cup removes brew.
- Reset, select the neural net, remove the cup and order 120 ml with oat milk. Expand the next choice to see the action scores, hand over and expect 180 ml total. This runs in the browser using the included weights.
- For the two-café comparison, open /cafe on the same server. Both managers work offline. Check the first difference at 00:20 on normal shift 1, rewind, and verify that each side receives identical customers. The neural manager uses a separate trained network for scheduling.
- The local page checks `codex login status` through its own server without a model turn. Only if explicitly requested and approved, select the optional Codex · LLM button and place an order. The CLI sends simulated state and a goal to the model. One handoff can consume up to six subscription requests. Never ask me to paste credentials or start a public tunnel.
- Show me how to take over and reset. Leave the app ready for me in offline mode. When I am finished, stop only this server with Ctrl+C. The simulation is in memory and there are no cloud resources to remove.
