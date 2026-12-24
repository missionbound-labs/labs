#!/usr/bin/env node
// @ts-check
// A toy build machine with the kind of tool agents are often given: "run any command". It runs
// nothing. It only says what a real one would have done.

import { serve } from './mcp.mjs';
import { ci, ciTools } from './toys.mjs';

await serve('ci-toy', ciTools, ci);
