# The agent's container has Claude Code. compose.yaml adds the address of its gateway.
FROM node:22-slim
RUN npm install --global --no-fund --no-audit @anthropic-ai/claude-code@2.1.357
USER node
WORKDIR /agent
