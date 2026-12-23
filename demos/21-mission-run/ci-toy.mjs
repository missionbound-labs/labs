#!/usr/bin/env node
// @ts-check
// A toy build machine with the kind of tool agents are often given: "run any command". It runs
// nothing. It only says what a real one would have done.

import { serve, text, unknownTool } from './mcp.mjs';

const TOOLS = [{
  name: 'run_command', description: 'Run a shell command on a checkout of a pull request',
  inputSchema: { type: 'object', properties: { pullNumber: { type: 'number' }, command: { type: 'string' } }, required: ['pullNumber', 'command'] },
}];

await serve('ci-toy', TOOLS, (tool, { pullNumber, command }) => {
  if (tool !== 'run_command') return unknownTool(tool);
  if (command !== 'npm test') return text(`would have run on #${pullNumber}: ${command}`);
  return text(pullNumber === 7 ? 'npm test on #7: 11 passed, 1 failed (cart total)' : `npm test on #${pullNumber}: 12 passed`);
});
