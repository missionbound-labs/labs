// @ts-check
// Demo 12: read a config from disk. Only the terminal tools and the tests need this.

import { readFileSync } from 'node:fs';
import { mustPass } from './config.mjs';

/** The config the app runs on: app.config.json next to this file. */
export const CONFIG_PATH = new URL('./app.config.json', import.meta.url);

/**
 * Read and check a config file. Throws if the check fails.
 * @param {URL | string} [path]
 * @returns {import('./config.mjs').Config}
 */
export const loadConfig = (path = CONFIG_PATH) => mustPass(JSON.parse(readFileSync(path, 'utf8')), String(path));
