// @ts-check
// Demo 13: reads the two documents of the spec from disk. The browser page fetches them instead.

import { readFileSync } from 'node:fs';

/** @param {string} name */
const read = (name) => JSON.parse(readFileSync(new URL(`spec/${name}`, import.meta.url), 'utf8'));

/** @returns {import('./spec.mjs').Spec} */
export const loadSpec = () => ({ openapi: read('operations.openapi.json'), chart: read('screens.statechart.json') });
