#!/usr/bin/env node
// @ts-check
// A toy stand-in for GitHub's MCP server, with the tool and argument names of the real one
// (github/github-mcp-server) and two open pull requests. Nothing here touches the network.
// What was written is kept in the file GITHUB_TOY_LOG, so two runs can work on one repository.
// GITHUB_TOY_LOSES=1 loses the answer to the first comment: the comment is there, and the caller reads an error.

import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { serve } from './mcp.mjs';
import { github, githubTools } from './toys.mjs';

/** @type {string[]} */
const memory = [];
const file = process.env.GITHUB_TOY_LOG;
/** @param {{ pr: number, did: string }} entry */
const write = (entry) => (file ? appendFileSync(file, JSON.stringify(entry) + '\n') : memory.push(JSON.stringify(entry)));
/** @param {number} pr */
const written = (pr) => (file ? (existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean) : []) : memory)
  .map((line) => JSON.parse(line)).filter((e) => e.pr === pr).map((e) => e.did);

await serve('github-toy', githubTools, github({ write, written, loses: process.env.GITHUB_TOY_LOSES === '1' }));
