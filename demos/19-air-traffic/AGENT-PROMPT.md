# Run Demo 19 locally

Show me your plan first. Use only the local demo folder. Ask before any cost, sign-in or setting change outside it. Stop and explain if anything critical is missing.

- Check for Node.js 20.10 or newer, a current browser supporting JSON modules and the bundled weights.json file. This lab requires no cloud resources, API keys, paid services, package installs or deployment.
- Run `node --test test.mjs` and `node demo.mjs` in this folder. All tests should pass. The default unattended run should show four rows of 36 exits, with violations confined to the unguarded neural controller.
- Run `node server.mjs`. Open the printed local URL. If the port is occupied use AIR_PORT for this process only. Leave other processes alone.
- Verify that the four panels share a clock. Click **To first difference** at 00:11. M103 has a northern route available in panel 04. Ask me to try it. Explain how to resume, rewind and reset.
- Leave the demo running for me. For teardown stop only this server with Ctrl+C and close its tab. There are no remote resources to remove.

For the throughput experiment, run `node evaluate.mjs` and open the **Version 2 · RL** link on that server. Verify 100 paired shifts, mean exits of 36.33 for first feasible and 39.37 for trained RL, and zero violations. Use **Training** for a temporary local training run. The separate CLI training command overwrites policy.json, so only use it if I request rebuilding the saved model.

Run `node distill.mjs` to verify the six rules without overwriting files. Confirm 8,150 training matches out of 8,894 decisions. Run `node evaluate.mjs --fresh` to compare all six controllers on 1,000 new shifts. Check the independent totals and agreement, then show me **Breakdown** in shift 1 for M101 and M104.
