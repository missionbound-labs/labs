// @ts-check
/** For a visitor's own coding agent. The page itself never runs any of this. */
export const setupPrompt=`Set up Crema with a chat, Demo 26 from Mission Bound Labs, on this computer. Reply in my language.

1. Check Git, Node.js 22+, npm, Codex CLI and that loopback port 8026 is free. Ask before installing anything missing, signing in or stopping a process.
2. Use a fresh folder. If crema-chat exists, pick a new name. Inspect scripts before running them.
   git clone --depth 1 https://github.com/missionbound-labs/labs.git crema-chat
   cd crema-chat
   npm ci --ignore-scripts --no-audit --no-fund
   node --test demos/26-crema-chat/test.mjs
3. Check codex login status. If needed, start codex login and let me sign in with ChatGPT myself. Never ask for keys, tokens or sign-in codes. Do not run a model turn or place an order.
4. Run npm run lab:26 and keep it running. Open http://127.0.0.1:8026 for me. Never publish a tunnel or expose the server.
5. Tell me that every order I type uses my ChatGPT plan: one request to read it and up to ten to make it. Explain how to stop the server with Ctrl+C.`;
