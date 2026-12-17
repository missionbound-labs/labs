import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('../', import.meta.url));
const readme = readFileSync(root + 'README.md', 'utf8');
const entries = [...readme.matchAll(/^\| (\d\d) \| (.*?) \| (.*?) \| (.*?) \|/gm)];
const folders = readdirSync(root + 'demos', { withFileTypes: true })
  .filter(d => d.isDirectory()).map(d => d.name);

const branchStart = readme.indexOf('\nIn development on separate branches.');
export const catalog = entries.map(entry => {
  const [, id, name, claim, platform] = entry;
  const link = name.match(/^\[(.+)\]\(demos\/([^/]+)\/\)$/);
  const slug = link?.[2];
  if (slug && (!slug.startsWith(id + '-') || !folders.includes(slug)
    || !['demo.mjs', 'test.mjs', 'AGENT-PROMPT.md'].every(f => existsSync(root+'demos/'+slug+'/'+f)))) {
    throw Error('Broken demo link for MB-' + id);
  }
  const stage = slug ? 'available' : branchStart >= 0 && entry.index > branchStart ? 'branch' : 'planned';
  return { id, title: link?.[1] ?? name, slug, claim, platform, stage };
});
if (catalog.some((row, i) => +row.id !== i + 1) ||
    folders.some(name => !catalog.some(row => row.slug === name))) {
  throw Error('Check numbering and folders in README.md');
}
