// @ts-check
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';

// The site has no copy of the demos. It reads each demo's README.md and AGENT-PROMPT.md
// straight from ../demos, so a demo's page changes in the same PR as the demo.
const folderOf = (/** @type {{ entry: string }} */ { entry }) => entry.split('/')[0];

const demos = defineCollection({
	loader: glob({ base: '../demos', pattern: '*/README.md', generateId: folderOf }),
});

const prompts = defineCollection({
	loader: glob({ base: '../demos', pattern: '*/AGENT-PROMPT.md', generateId: folderOf }),
});

export const collections = { demos, prompts };
