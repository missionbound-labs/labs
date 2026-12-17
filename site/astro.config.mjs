// @ts-check
import { defineConfig } from 'astro/config';
import { remarkDemoLinks } from './src/lib/remark-demo-links.mjs';
import { remarkMermaid } from './src/lib/remark-mermaid.mjs';

export default defineConfig({
	// The domain is not connected yet. Change this one line when it is.
	site: 'https://missionbound.dev',
	trailingSlash: 'always',
	markdown: {
		remarkPlugins: [remarkMermaid, remarkDemoLinks],
	},
});
