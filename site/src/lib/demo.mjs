// @ts-check
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import media from '../data/media.json' with { type: 'json' };
import { REPO, BRANCH } from './links.mjs';

// The build runs from site/, so the demos folder is one level up.
const DEMOS_DIR = resolve(process.cwd(), '../demos') + '/';

/**
 * @typedef {{ title: string, url: string | null, where?: string }} MediaLink
 * @typedef {{ live: string | null, posts: MediaLink[], videos: MediaLink[], slides: string | null }} Media
 */

/** What the site shows about one demo, read from its README. @param {{ id: string, body?: string }} entry */
export function describe(entry) {
	const body = entry.body ?? '';
	const h1 = body.match(/^#\s+(.+)$/m)?.[1]?.trim() ?? entry.id;
	const m = h1.match(/^Demo\s+(\d+):\s*(.+)$/);
	const number = m?.[1] ?? entry.id.slice(0, 2);
	const title = m?.[2] ?? h1;
	// The claim is the first paragraph that starts with **Claim.**, or else the first paragraph.
	const paragraphs = body.split(/\n\s*\n/).map((p) => p.trim());
	const claimPara =
		paragraphs.find((p) => p.startsWith('**Claim.**')) ??
		paragraphs.find((p) => p && !p.startsWith('#')) ??
		'';
	const claim = claimPara.replace(/^\*\*Claim\.\*\*\s*/, '').replace(/\s+/g, ' ');
	const onAws = existsSync(`${DEMOS_DIR}${entry.id}/provision.mjs`);
	/** @type {Media} */
	const links = /** @type {any} */ (media)[entry.id] ?? { live: null, posts: [], videos: [], slides: null };
	return {
		id: entry.id,
		number,
		title,
		claim,
		runsOn: onAws ? 'AWS (a temporary stand in your account)' : 'Your machine',
		onAws,
		code: `${REPO}/tree/${BRANCH}/demos/${entry.id}/`,
		links,
	};
}

/** The prompt itself: everything after the first line that is only "---". @param {string} body */
export function promptText(body) {
	const i = body.search(/^---\s*$/m);
	return (i === -1 ? body : body.slice(i).replace(/^---\s*\n/, '')).trim();
}
