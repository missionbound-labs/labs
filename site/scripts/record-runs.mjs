#!/usr/bin/env node
// @ts-check
// Records a real run of each local demo for the site's "Recorded run" section.
//   node scripts/record-runs.mjs              # every demo that runs on your machine
//   node scripts/record-runs.mjs 01-absent-tool 02-reviewer-cannot-approve
// It runs `node demo.mjs` in the demo's folder, captures what it prints and writes
// src/data/runs/<demo>.json. Demos with provision.mjs (AWS stands) are skipped: record
// those by hand after a run on a real stand.

import { spawnSync, execFileSync } from 'node:child_process';
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const site = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const demosDir = resolve(site, '../demos');
const outDir = join(site, 'src/data/runs');

const wanted = process.argv.slice(2);
const ids = wanted.length
	? wanted
	: readdirSync(demosDir, { withFileTypes: true })
			.filter((d) => d.isDirectory() && /^\d\d-/.test(d.name))
			.map((d) => d.name);

let commit = null;
try {
	commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: demosDir, encoding: 'utf8' }).trim();
} catch {}

let failed = 0;
for (const id of ids) {
	const dir = join(demosDir, id);
	if (!existsSync(join(dir, 'demo.mjs'))) {
		console.log(`skip ${id}: no demo.mjs`);
		continue;
	}
	if (existsSync(join(dir, 'provision.mjs'))) {
		console.log(`skip ${id}: needs a stand in AWS`);
		continue;
	}
	const run = spawnSync(process.execPath, ['demo.mjs'], { cwd: dir, encoding: 'utf8', timeout: 120_000 });
	if (run.status !== 0) {
		failed++;
		console.log(`FAIL ${id}: exit ${run.status}\n${(run.stderr || '').trim().split('\n').slice(-3).join('\n')}`);
		continue;
	}
	const lines = run.stdout.replace(/\s+$/, '').split('\n');
	const record = {
		demo: id,
		command: 'node demo.mjs',
		recordedAt: new Date().toISOString(),
		node: process.version,
		commit,
		lines,
	};
	writeFileSync(join(outDir, `${id}.json`), JSON.stringify(record, null, '\t') + '\n');
	console.log(`ok   ${id}: ${lines.length} lines`);
}
process.exitCode = failed ? 1 : 0;
