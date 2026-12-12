// @ts-check
/**
 * Where a link written inside a demo's README or AGENT-PROMPT.md should point on the site.
 * The Markdown files stay written for GitHub; the site rewrites relative links:
 *   AGENT-PROMPT.md       -> the demo's prompt page on the site
 *   ../NN-name/           -> that demo's page on the site
 *   anything else         -> the file or folder on GitHub
 */

export const REPO = 'https://github.com/missionbound-labs/labs';
export const BRANCH = 'main';

/**
 * @param {string} href the link as written in the Markdown
 * @param {string} demoId the folder of the demo the Markdown belongs to, e.g. "03-mandate-gate"
 * @returns {string}
 */
export function siteHref(href, demoId) {
	if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith('#') || href.startsWith('/')) return href;
	const [pathPart, hash = ''] = href.split('#');
	const anchor = hash ? `#${hash}` : '';
	const parts = [];
	for (const seg of `demos/${demoId}/${pathPart}`.split('/')) {
		if (seg === '' || seg === '.') continue;
		if (seg === '..') parts.pop();
		else parts.push(seg);
	}
	const isDir = pathPart === '' || pathPart.endsWith('/');
	if (parts[0] === 'demos' && parts.length === 2 && isDir) return `/demos/${parts[1]}/${anchor}`;
	if (parts[0] === 'demos' && parts.length === 3 && parts[2] === 'AGENT-PROMPT.md') {
		return `/demos/${parts[1]}/prompt/${anchor}`;
	}
	return `${REPO}/${isDir ? 'tree' : 'blob'}/${BRANCH}/${parts.join('/')}${isDir ? '/' : ''}${anchor}`;
}

/** @param {string} filePath a path ending in demos/<id>/<file>.md @returns {string | undefined} */
export function demoIdFromPath(filePath) {
	const m = filePath.replace(/\\/g, '/').match(/demos\/([^/]+)\/[^/]+\.md$/);
	return m ? m[1] : undefined;
}
