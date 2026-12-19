// @ts-check
/** @param {string} id */
const el=id=>/** @type {any} */(document.getElementById(id));

const names=['Free Play','Validated Play','Hypermedia'];
const descriptions=[
  'Any move can be written to a copy. An illegal position ends the trial.',
  'Any move can be proposed. A referee rejects illegal moves before play.',
  'Only legal moves are offered. The referee checks the choice again.'
];
const shapes={
  p:'<path d="M11 36Q11 30 16 26Q12 21 17 17A6 6 0 1 1 27 17Q32 21 28 26Q33 30 33 36Z"/>',
  r:'<path d="M9 6H15V11H19V6H25V11H29V6H35V16L30 20V30L34 35H10L14 30V20L9 16Z"/><path d="M10 16H34M14 21H30M14 30H30"/>',
  n:'<path d="M9 35Q11 28 20 24L24 17Q20 17 16 20L9 25L5 20L14 10L13 4L21 8Q36 7 35 35Z"/><path d="M24 11Q32 17 30 29M14 14L16 13M8 20L10 20" fill="none"/>',
  b:'<path d="M10 35L16 29Q10 23 14 17L22 7L30 17Q34 23 28 29L34 35Z"/><circle cx="22" cy="7" r="3"/><path d="M17 14L24 22M15 26H29M16 30H28"/>',
  q:'<path d="M12 29L6 12L16 21L14 9L22 20L22 6L29 21L31 9L30 21L38 12L32 29L34 35H10Z"/><path d="M11 26Q22 22 33 26M12 30Q22 27 32 30" fill="none"/>'+
    [[6,12],[14,9],[22,6],[31,9],[38,12]].map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="2.5"/>').join(''),
  k:'<path d="M22 3V12M17 7H27" stroke-width="3"/><path d="M12 29Q-2 12 14 13Q18 13 22 19Q27 10 34 14Q42 18 32 29L33 35H11Z"/><path d="M22 19V25M11 27Q22 22 33 27M12 31Q22 27 32 31" fill="none"/>'
};
/** @param {string} p */
function piece(p){
  const white=p===p.toUpperCase();
  return '<svg aria-hidden="true" viewBox="0 0 44 44" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.8" fill="'+
    (white?'#fffef3':'#182824')+'" stroke="'+(white?'#182824':'#0b1410')+'">'+shapes[/** @type {keyof shapes} */(p.toLowerCase())]+
    '<path d="M10 35H34L36 39H8Z"/></svg>';
}
/** @param {string} fen @param {string} move @param {boolean} bad @param {boolean} edit */
export function diagram(fen,move,bad,edit){
  const grid=fen.split(' ')[0].replaceAll('/','').replace(/\d/g,d=>' '.repeat(+d)).split('');
  const squares=grid.map((_,i)=>'abcdefgh'[i%8]+(8-Math.floor(i/8)));
  const from=squares.indexOf(move.slice(0,2)),to=squares.indexOf(move.slice(2,4));
  if(edit&&from>=0&&to>=0){grid[to]=grid[from];grid[from]=' ';}
  return '<div class="board" role="img" aria-label="Chess position, White at bottom">'+grid.map((p,i)=>{
    const row=Math.floor(i/8),file=i%8;
    return '<div class="square'+((file+row)%2?' dark':'')+([from,to].includes(i)?bad?' bad':' mark':'')+'">'+
      (file?'':'<span class="coord">'+(8-row)+'</span>')+(row===7?'<span class="coord file">'+squares[i][0]+'</span>':'')+
      (p===' '?'':piece(p))+'</div>';
  }).join('')+'</div>';
}
const [config,record]=await Promise.all(['scenarios.json','replay.json'].map(async file=>{
  const response=await fetch(file);
  if(!response.ok){el('error').hidden=false;el('error').textContent='Could not load games. Reload to try again.';throw Error(file)}
  return response.json();
}));
const pos=el('position'),attempt=el('attempt'),view=el('view');
for(const id of ['opening','pin','mate'])pos.add(new Option(config.positions[id].title,id));
let source='',tick=0;
let timer;
/** @type {any[]} */
let boards=[];
const fullGame=()=>source==='replay'&&pos.value==='opening';
el('pgn').href=URL.createObjectURL(new Blob([record.review.games.map((/** @type {any} */ g)=>g.pgn).join('\n\n')+'\n'],{type:'application/x-chess-pgn'}));
/** @param {number} i */
function engineNote(i){
  if(!fullGame())return '';
  const scores=record.review.games[i].scores;
  const s=scores[Math.min(tick,scores.length-1)];
  const value=s.score==='mate'?s.value===0?'1–0':'Mate in '+Math.abs(s.value):(s.value>0?'+':'')+(s.value/100).toFixed(2);
  return '<div class="engine"><b>White '+value+'</b><span>'+(s.best?'Engine choice · '+escaped(s.best):'Checkmate')+'</span></div>';
}
const end=()=>Math.max(0,...boards.map(b=>b.history.length*2-(b.history.at(-1)?.black?0:1)));
/** @param {string} text */
function escaped(text){const span=document.createElement('span');span.textContent=text;return span.innerHTML;}
function inspect(){
  const b=boards[view.selectedIndex],h=b.history[attempt.selectedIndex];
  el('json').textContent=JSON.stringify(h?{instructions:config.instructions,modelInput:h.input,responseSchema:h.schema,
    proposal:{move:h.move},referee:{legalMoves:h.legal,accepted:h.ok,effect:h.effect},opponent:h.black,usage:h.usage,elapsedMs:h.ms}:
    {position:config.positions[pos.value].fen,interface:descriptions[view.selectedIndex]},null,2);
}
function refreshInspector(){
  const count=boards[view.selectedIndex].history.length;
  attempt.replaceChildren();
  for(let i=1;i<=count;i++)attempt.add(new Option(String(i)));
  attempt.disabled=count===0;
  attempt.selectedIndex=Math.min(count-1,Math.max(0,Math.ceil(tick/2)-1));
  inspect();
}
function stop(){
  clearInterval(timer);timer=undefined;el('play').textContent='▶ Play';
}
function render(){
  if(tick>=end())stop();
  const n=Math.ceil(tick/2);
  el('prev').disabled=!tick;el('next').disabled=tick>=end();
  el('count').textContent='Step '+tick+' / '+end();
  el('timeline').hidden=!fullGame();
  el('seek').value=String(tick);
  el('boards').innerHTML=boards.map((b,i)=>{
    const shown=b.history.slice(0,n),last=shown.at(-1);
    const black=!!last?.black && (tick%2===0||shown.length<n);
    const done=last?.outcome&&(!last.black||black);
    const status=done?last.outcome:last&&!last.ok?last.effect:!last?'White to move':black?'White to move':last.black?'Black to move':last.effect;
    const bad=!!last&&!last.ok;
    const fen=last?(black?last.after:last.afterWhite):config.positions[pos.value].fen;
    const move=last?(black?last.black:last.move):'';
    const total=shown.reduce((/** @type {number} */ sum,/** @type {any} */h)=>sum+(h.usage?.input_tokens||0)+(h.usage?.output_tokens||0),0);
    const rows=shown.map((/** @type {any} */h,/** @type {number} */j)=>
      '<li class="'+(h.ok?'':'invalid')+'"><span>'+(j+1)+'.</span><b>'+escaped(h.whiteSan||h.move)+'</b>'+
      (h.ok?((j===shown.length-1&&!black)?'':escaped(h.blackSan)):h.effect)+'</li>').join('');
    return '<article><div class="title"><h2>'+names[i]+'</h2><span class="badge'+(bad?' warn':'')+'">'+status+'</span></div>'+
      '<p class="description">'+descriptions[i]+'</p>'+diagram(fen,move,bad,last?.effect==='Applied to copy')+
      '<div class="metrics"><div><span>Attempts</span><b>'+shown.length+'</b></div><div><span>Move field</span><b>'+
      (i<2?'Free':(last||b.history[0])?.legal?.length!=null?(last||b.history[0]).legal.length+' options':'List')+'</b></div><div><span>Illegal</span><b>'+
      shown.filter((/** @type {any} */h)=>!h.ok).length+'</b></div><div><span>Tokens</span><b>'+
      (total?total.toLocaleString('en-US'):source==='script'?'0':'—')+'</b></div></div>'+engineNote(i)+'<ol>'+rows+'</ol></article>';
  }).join('');
  for(const list of document.querySelectorAll('ol'))list.scrollTop=list.scrollHeight;
  el('summary').textContent=!tick?'All three boards start from the same position. Follow White’s choice and Black’s reply one step at a time.':
    source==='script'&&pos.value==='pin'?'The scripted knight move exposes the king. Free Play shows the broken copy. Validated Play spends an attempt on a rejection. Hypermedia never offers e2f4.':
    tick===end()&&boards.every(b=>b.outcome)?boards.map((b,i)=>names[i]+' · '+b.outcome).join('   /   ')+'. A budget stop leaves the result open.':
    'Highlighted squares show the last move. Open Under the hood to compare the exact choices sent to the player.';
  if(fullGame()){
    el('summary').textContent=tick===19?'All 29 White proposals were legal. White delivered mate on move 9 in Free Play and move 10 on the other boards.':
      tick>=17?'Free Play has finished. The other two boards follow the same mating pattern one move later.':
      tick>=13?'First split · Free Play chose Qe2. Both other boards chose Bc4. White has a winning position in all three games.':
      tick>=9?'White chose Nf3 on move 5. Stockfish preferred Bb5+ at this search budget. Both keep a large advantage.':
      tick>=6?'Black just gave up the queen for a pawn. Stockfish preferred 3…Qd8. The advantage swings from +0.66 to +8.15 for White.':
      'Stockfish 19 Lite reviewed each position after the game at 300,000 nodes. Positive scores favor White. Engine choice is the suggested next move.';
  }
  refreshInspector();
}
function choose(kind){
  stop();
  if(kind==='script'&&pos.value==='opening'&&source!=='script')pos.value='pin';
  source=kind;
  for(const k of ['replay','script'])el(k).setAttribute('aria-pressed',String(k===kind));
  el('raw').hidden=kind!=='replay';
  el('source').textContent=kind==='script'?'OFFLINE · SCRIPTED':'RECORDED · CODEX CLI';
  el('player').textContent=kind==='script'?'Scripted player':record.model;
  el('note').textContent=fullGame()?'Watch Black’s queen on move 3 and White’s choice on move 7.':config.positions[pos.value].note;
  el('cost').textContent='No live requests';
  boards=kind==='script'?config.scripted[pos.value]:record.experiments.find(e=>e.position===pos.value).boards;
  tick=kind==='script'&&pos.value==='pin'?1:0;
  render();
}
for(const k of ['replay','script'])el(k).onclick=()=>choose(k);
pos.onchange=()=>choose(source);
view.onchange=refreshInspector;attempt.onchange=inspect;
/** @param {number} step */
function jump(step){stop();tick=Math.min(end(),Math.max(step,0));render();}
el('seek').oninput=()=>jump(Number(el('seek').value));
el('first').onclick=()=>jump(0);
el('queen').onclick=()=>jump(6);
el('split').onclick=()=>jump(13);
el('finish').onclick=()=>jump(end());
el('prev').onclick=()=>{stop();tick--;render();};
el('next').onclick=()=>{stop();tick++;render();};
el('play').onclick=()=>{
  if(timer)return stop();
  if(tick>=end()){tick=0;render();}
  el('play').textContent='Ⅱ Pause';
  timer=setInterval(()=>{tick++;render();},1350);
};
choose(location.hash==='#simulate'?'script':'replay');
