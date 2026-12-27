// @ts-check
// Bundle the browser UI, tiny network and loopback client. Keep the CLI and server local.
import { readFile, writeFile, mkdir, copyFile, cp } from 'node:fs/promises';
import { compare, positions, instructions } from '../demos/17-ai-chess-arena/arena.mjs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { explain } from './lesson.mjs';
import { lessons } from '../site/lessons.mjs';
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
  .replace('./app.mjs','./app.js')
  .replace('<div class="brand">','<a class="brand" href="../" style="text-decoration:none;color:inherit">')
  .replace('</span></div>', '</span></a>');
if (!html.includes('id="codex"') || !html.includes('<dialog id="setup"') || !html.includes('id="neural"') || !html.includes('</span></a>')) throw Error('Check Crema markup');
await mkdir(out, {recursive:true});
const dist=join(root,'dist');
for(const file of ['index.html','gallery.css','gallery.js','guide.css','guide.js','mark.svg','art','demos']){
  await cp(join(root,'site',file),join(dist,file),{recursive:true});
}
await write('index.html', html);
for (const name of ['app','lang','machine','scene','sound','i18n','volume','neural','connect','webmcp',
  'transfer-ui','transfer-core','training','cafe','cafe-art','cafe-ui']) {
  const code = (await read(name+'.mjs')).replaceAll(".mjs'", ".js'");
  if (code.includes('/choose') || code.includes('node:')) throw Error('Unexpected server dependency');
  await write(name+'.js', code);
}
await write('driver.js', 'export const choose = null;\nexport const canUseCodex = async () => false;\n');
for (const name of ['style.css','crema.glb','volume.json','weights.json','cafe-weights.json']) await copyFile(join(src,name),join(out,name));
for(const name of ['cafe','transfer']){
  const page=(await read(name+'.html')).replace('.mjs"', '.js"')
    .replace('<strong>Crema</strong>', '<strong><a href="../#experiments" style="color:inherit;text-decoration:none">← Crema</a></strong>')
    .replace('<div class="brand">','<a href="../#experiments" class="brand" style="text-decoration:none">').replace('Crema</div><h1','Crema</a><h1');
  await write(name+'.html',page);
}
// Demo 26 is a copy of Crema with a chat. It has its own folder on the site and shares no file with /crema/.
const chatSource=join(root,'demos/26-crema-chat'),chatOut=join(dist,'crema-chat');
await mkdir(chatOut,{recursive:true});
for(const name of ['app','chat','setup','i18n','machine','volume','neural','scene','sound','webmcp','site-driver']){
  const code=(await readFile(join(chatSource,name+'.mjs'),'utf8')).replaceAll(".mjs'",".js'");
  if(/['"]node:|['"]\/(order|move|capabilities)['"]/.test(code))throw Error('Unexpected server dependency in '+name);
  await writeFile(join(chatOut,(name==='site-driver'?'driver':name)+'.js'),code);
}
const chatPage=(await readFile(join(chatSource,'index.html'),'utf8')).replace('./app.mjs','./app.js')
  .replace('<div class="brand">','<a class="brand" href="../" style="text-decoration:none;color:inherit">').replace('</span></div>','</span></a>');
if(!chatPage.includes('id="chatForm"')||!chatPage.includes('</span></a>'))throw Error('Check Crema chat markup');
await writeFile(join(chatOut,'index.html'),chatPage);
for(const name of ['style.css','chat.css','crema.glb','volume.json','weights.json'])await copyFile(join(chatSource,name),join(chatOut,name));
const chess=join(dist,'chess');
await mkdir(chess,{recursive:true});
const scripted={};
for(const id of /** @type {Array<keyof typeof positions>} */(Object.keys(positions)))scripted[id]=await compare(id,3,null);
await writeFile(join(chess,'scenarios.json'),JSON.stringify({positions,instructions,scripted}));
/** @type {[string, string, string[]][]} */
const bundles = [
  ['13-speech-cannot-commit','speech',['index.html','style.css','page.mjs','words.mjs','app.mjs','spec.mjs','business.mjs','chat.mjs','speech.mjs','screens.mjs',
    'spec/operations.openapi.json','spec/screens.statechart.json']],
  ['24-checked-function','functions',['index.html','style.css','ui.mjs','check.mjs','language.mjs','labels.mjs','run.mjs','gateway.mjs','toys.mjs','labels.json','sources.json',
    ...['answer_ticket','tell_waiting','reply_about_outage','send_refund_form','triage_ticket','tell_queue_about_outage','mail_sales','send_refund_policy','send_page'].map(name=>`functions/${name}.js`)]],
  ['21-mission-run','runs',['index.html','build.html','report.html','style.css','ui.mjs','build-ui.mjs','report-ui.mjs','view.mjs','draft.mjs','room.mjs','mission.mjs','agent.mjs','toys.mjs','answers.mjs',
    'mission.json','mission-unpinned.json','mission-report.json']],
  ['20-jev-bill','jev',['index.html','lab.mjs','engine.mjs','style.css','replay.json','DATA_LICENSE.md','TYPESAFE-LICENSE.txt']],
  ['12-chat-is-a-gui','chat-gui',['index.html','style.css','ui.mjs','app.mjs','app.config.json','config.mjs','chat.mjs','interpreters.mjs','attacks.mjs','bad-configs.mjs']],
  ['14-webmcp-gift','gift',['index.html','style.css','ui.mjs','experiment.mjs','browser.mjs','frame.html','frame.mjs','vendor/polyfill.js','vendor/LICENSE']],
  ['17-ai-chess-arena','chess',['index.html','ui.mjs','arena.css','replay.json']],
  ['19-air-traffic','air-traffic',['index.html','style.css','app.mjs','world.mjs','engine.mjs','radar.mjs','weights.json',
    'lang.mjs','capacity.html','capacity.css','capacity.mjs','race.mjs','benchmark.mjs','learn.mjs','coach.mjs','policy.json','scorecard.mjs']]
];
for (const [directory,output,files] of bundles){
  await mkdir(join(dist,output),{recursive:true});
  for(const file of files){
    let code=await readFile(join(root,'demos',directory,file),'utf8');
    if(code.includes('node:'))throw Error('Server import in '+file);
    if(output==='air-traffic'&&file.endsWith('.html')){
      code=code.replace('<div class="brand">','<a class="brand" href="../#experiments" style="text-decoration:none;color:inherit" title="All experiments" data-ru-title="Все эксперименты">')
        .replace('</small></div></div>','</small></div></a>');
    }
    await mkdir(dirname(join(dist,output,file)),{recursive:true});
    await writeFile(join(dist,output,file.replace('.mjs','.js')),code.replaceAll(".mjs'",".js'").replaceAll('.mjs"','.js"'));
  }
}
for (const file of ['LICENSE','build/three.core.min.js','build/three.module.min.js',
  'examples/jsm/loaders/GLTFLoader.js','examples/jsm/utils/BufferGeometryUtils.js',
  'examples/jsm/environments/RoomEnvironment.js','examples/jsm/controls/OrbitControls.js']) {
  for (const folder of [out,chatOut]) {
    const target = join(folder,file.replace(/^(build|examples\/jsm)\//,'').replace('LICENSE','THREE-LICENSE.txt'));
    await mkdir(dirname(target),{recursive:true});
    await copyFile(join(three,file),target);
  }
}

// Only the static site gets gallery guides. The standalone labs keep their original UI.
for (const route of /** @type {(keyof typeof lessons)[]} */ (Object.keys(lessons))) {
  const target = join(dist,route);
  await writeFile(target, explain(route, await readFile(target,'utf8')));
}
