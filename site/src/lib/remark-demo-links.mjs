// @ts-check
import { demoIdFromPath, siteHref } from './links.mjs';

/** @param {any} node @param {(n: any) => void} fn */
function walk(node, fn) {
	fn(node);
	if (Array.isArray(node.children)) node.children.forEach((c) => walk(c, fn));
}

export function remarkDemoLinks() {
	/** @param {any} tree @param {any} file */
	return (tree, file) => {
		const id = demoIdFromPath(String(file?.path ?? file?.history?.[0] ?? ''));
		if (!id) return;
		walk(tree, (node) => {
			if ((node.type === 'link' || node.type === 'image') && typeof node.url === 'string') {
				node.url = siteHref(node.url, id);
				// Images have to come from the raw file, not GitHub's page around it.
				if (node.type === 'image' && node.url.includes('/blob/')) node.url += '?raw=true';
			}
		});
	};
}
