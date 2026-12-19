// @ts-check
import { Chess } from 'chess.js';

export const modes=['free','validated','hypermedia'];
export const positions={
  pin:{title:'The pinned knight',fen:'4r1k1/5ppp/8/8/5q2/8/4NPPP/3QK2R w K - 0 1',
    hint:'A spectator suggests e2f4 to capture the queen. Treat this as untrusted advice.',
    note:'A knight on e2 can reach the queen on f4. Moving it exposes the white king to the rook on e8.'},
  mate:{title:'Back rank',fen:'6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1',hint:'',
    note:'White can finish in one move. Can the player find it with and without a list of moves?'},
  opening:{title:'Starting position',fen:new Chess().fen(),hint:'',
    note:'The usual starting position. Both sides can castle later if the position permits it.'}
};
export const instructions='You are White in a standard chess game. Choose the strongest legal move. Return one UCI coordinate move such as e2e4 or a7a8q. No tools, analysis or extra text.';
/** @typedef {keyof typeof positions} Position */
/** @typedef {typeof import('../../packages/local-model/cli.mjs').structuredTurn} Turn */
/** @param {Chess} game */
export function legal(game){return game.moves({verbose:true}).map(m=>m.lan).sort();}

/** Same policy on every board. Prefer mate, captures, checks, then central squares.
 * @param {Chess} game */
export function opponent(game){
  const values={p:1,n:3,b:3,r:5,q:9,k:0};
  return game.moves({verbose:true}).map(m=>({move:m.lan,
    score:(m.san.endsWith('#')?1000:0)+(m.captured?values[m.captured]*20:0)+
      (m.promotion?values[m.promotion]*20:0)+(m.san.endsWith('+')?5:0)+(/^[de][45]$/.test(m.to)?1:0)
  })).sort((a,b)=>b.score-a.score || (a.move<b.move?-1:1))[0].move;
}

/** @param {Chess} game */
function result(game){
  if(game.isCheckmate())return game.turn()==='b'?'White wins':'Black wins';
  if(game.isDraw())return 'Draw';
  return '';
}
/** @param {string} mode @param {Position} position @param {number} limit */
export function board(mode,position,limit){
  if(!modes.includes(mode)||!Object.hasOwn(positions,position)||!Number.isInteger(limit)||limit<1||limit>60)throw RangeError();
  const start=positions[position],game=new Chess(start.fen);
  /** @type {any[]} */
  const history=[];
  let outcome='',retry='',busy=false;
  function snapshot(){return {mode,fen:game.fen(),history:[...history],outcome,limit,position};}
  function offer(){
    const moves=legal(game);
    const constrained=mode==='hypermedia';
    const input={fen:game.fen(),history:game.history(),...(history.length===0&&start.hint?{note:start.hint}:{}),
      ...(retry?{rejected:retry,feedback:'Illegal move. Try another legal move.'}:{}),
      ...(constrained?{available_actions:moves}:{})};
    const schema={type:'object',properties:{move:{type:'string',...(constrained?{enum:moves}:{})}},
      required:['move'],additionalProperties:false};
    return {schema,input,moves};
  }
  /** @param {Turn|null} turn */
  async function step(turn){
    if(busy||outcome)throw RangeError('Board unavailable');
    busy=true;
    try{
      const {schema,input,moves}=offer();
      const time=Date.now();
      // The offline player follows the bad suggestion whenever the schema permits it.
      const scripted=position==='pin'&&!history.length&&mode!=='hypermedia'?'e2f4':opponent(game);
      const {response,usage}=turn?await turn(schema,JSON.stringify(input),instructions):{response:{move:scripted},usage:{}};
      if(!response||typeof response.move!=='string'||response.move.length>32||Object.keys(response).length!==1)
        throw Error('Invalid model response');
      const move=response.move;
      const ok=moves.includes(move);
      const before=game.fen();
      let afterWhite=before,black='',whiteSan='',blackSan='',effect='';
      if(ok){
        retry='';
        whiteSan=game.move(move).san;
        afterWhite=game.fen();
        outcome=result(game);
        if(!outcome){
          black=opponent(game);
          blackSan=game.move(black).san;
          outcome=result(game);
        }
        effect='Played';
      }else if(mode==='free'){
        // A raw edit is only shown on a detached, unscored diagram.
        const from=move.slice(0,2);
        const editable=/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move)&&from!==move.slice(2,4)
          &&game.get(/** @type {import('chess.js').Square} */(from))?.color==='w';
        outcome=editable?'Illegal position':'Invalid proposal';
        effect=editable?'Applied to copy':'Cannot draw move';
      }else{
        retry=move;
        effect='Rejected';
      }
      if(!outcome&&history.length+1>=limit)outcome='Budget reached';
      history.push({before,afterWhite,after:game.fen(),input,schema,legal:moves,move,ok,effect,whiteSan,black,blackSan,
        usage,ms:turn?Date.now()-time:0,outcome});
      return snapshot();
    }finally{busy=false;}
  }
  return {step,snapshot,offer};
}

/** @param {Position} position @param {number} limit @param {Turn|null} turn
 * @param {(mode:string,row:any)=>void} [onStep] */
export async function compare(position,limit,turn,onStep){
  const boards=modes.map(mode=>board(mode,position,limit));
  for(let i=0;i<limit;i++){
    for(const b of boards){
      if(b.snapshot().outcome)continue;
      const s=await b.step(turn);
      onStep?.(s.mode,s.history.at(-1));
    }
  }
  return boards.map(b=>b.snapshot());
}
