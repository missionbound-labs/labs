// @ts-check
// Bundle browser files and the tiny network. No external inference or local server.
import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
// Validate the same volume specification the browser and local server consume.
import '../demos/18-coffee-machine/volume.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const demo = 'demos/18-coffee-machine';
const src = join(root, demo);
const out = join(root, 'dist', 'crema');
const three = join(root, 'node_modules/three');
const read = name => readFile(join(src, name), 'utf8');
const write = (name, value) => writeFile(join(out, name), value);
const installed = JSON.parse(await readFile(join(three, 'package.json'),'utf8'));
if (installed.version !== JSON.parse(await read('package.json')).dependencies.three)
  throw Error('Run npm ci in Labs first');
const html = (await read('index.html'))
  .replace(/<button id="codex"[^>]*>.*?<\/button>/, '')
  .replace('./app.mjs','./app.js')
  .replace('<div class="brand">','<a class="brand" href="../" style="text-decoration:none;color:inherit">')
  .replace('</span></div>', '</span></a>');
if (html.includes('id="codex"') || !html.includes('id="neural"') || !html.includes('</span></a>')) throw Error('Check Crema markup');
await mkdir(out, {recursive:true});
await copyFile(join(root,'site/index.html'),join(root,'dist/index.html'));
await write('index.html', html);
for (const name of ['app','machine','scene','sound','i18n','volume','neural','connect']) {
  const code = (await read(name+'.mjs')).replaceAll(".mjs'", ".js'");
  if (code.includes('/choose') || code.includes('node:')) throw Error('Unexpected server dependency');
  await write(name+'.js', code);
}
await write('driver.js', 'export const choose = null;\nexport const canUseCodex = async () => false;\n');
for (const name of ['style.css','crema.glb','volume.json','weights.json']) await copyFile(join(src,name),join(out,name));
for (const file of ['LICENSE','build/three.core.min.js','build/three.module.min.js',
  'examples/jsm/loaders/GLTFLoader.js','examples/jsm/utils/BufferGeometryUtils.js',
  'examples/jsm/environments/RoomEnvironment.js','examples/jsm/controls/OrbitControls.js']) {
  const target = join(out,file.replace(/^(build|examples\/jsm)\//,'').replace('LICENSE','THREE-LICENSE.txt'));
  await mkdir(dirname(target),{recursive:true});
  await copyFile(join(three,file),target);
}
