# The agent's container: Claude Code, the address of its gateway, and nothing about the mission.
FROM node:22-slim
RUN npm install --global --no-fund --no-audit @anthropic-ai/claude-code@2.1.357
COPY mcp.json probe.mjs /agent/
USER node
WORKDIR /agent
