// @ts-check
/**
 * Turns ```mermaid blocks into <pre class="mermaid"> so the browser draws them,
 * the same way GitHub does, instead of showing them as highlighted code.
 */

/** @param {string} s */
const escapeHtml = (s) =>
	s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** @param {any} node @param {(n: any, i: number, p: any) => void} fn @param {any} [parent] */
function walk(node, fn, parent) {
	if (Array.isArray(node.children)) node.children.forEach((c, i) => walk(c, fn, node));
	if (parent) fn(node, parent.children.indexOf(node), parent);
}

export function remarkMermaid() {
	/** @param {any} tree */
	return (tree) => {
		walk(tree, (node, i, parent) => {
			if (node.type === 'code' && node.lang === 'mermaid') {
				parent.children[i] = {
					type: 'html',
					value: `<pre class="mermaid">${escapeHtml(node.value)}</pre>`,
				};
			}
		});
	};
}
