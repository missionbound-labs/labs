// @ts-check

import test from 'node:test';
import assert from 'node:assert/strict';
import {Chess} from 'chess.js';
import {readFileSync} from 'node:fs';

import {board,compare,positions,legal,instructions,modes} from './arena.mjs';

/** @param {string} move */
const player=move=>async()=>({response:{move},usage:{}});

test('the two unconstrained players get exactly the same initial challenge',()=>{
  const [f,v,h]=modes.map(m=>board(m,'pin',3).offer());
  assert.deepEqual(f,v);
  assert.ok(!('available_actions' in f.input));
  assert.ok(!('enum' in f.schema.properties.move));
  assert.deepEqual(h.input.available_actions,h.moves);
  assert.deepEqual(h.schema.properties.move.enum,h.moves);
  assert.ok(h.moves.includes('e1g1'));
  assert.ok(!h.moves.includes('e2f4'));
});

test('an illegal capture breaks only a copy, consumes one validated attempt and is absent from the menu',async()=>{
  const [free,validated,hyper]=await compare('pin',3,null);
  assert.equal(free.history.length,1);
  assert.equal(free.outcome,'Illegal position');
  assert.equal(free.fen,positions.pin.fen);
  assert.equal(validated.history[0].after,positions.pin.fen);
  assert.equal(validated.history[0].black,'');
  assert.equal(validated.history[1].input.rejected,'e2f4');
  assert.equal(validated.history[1].move,hyper.history[0].move);
  assert.equal(hyper.history[0].ok,true);
  assert.notDeepEqual(hyper.history[1].input.available_actions,hyper.history[0].input.available_actions);
});

test('even a forged out-of-menu response cannot move the authoritative board',async()=>{
  const b=board('hypermedia','pin',2);
  const first=await b.step(player('e2f4'));
  assert.equal(first.fen,positions.pin.fen);
  assert.equal(first.history[0].effect,'Rejected');
  const end=await b.step(player('e2f4'));
  assert.equal(end.outcome,'Budget reached');
  await assert.rejects(b.step(null));
});

test('the rules cover promotion, castling rights and en passant',()=>{
  const game=new Chess();
  for(const move of ['e4','a6','e5','d5'])game.move(move);
  assert.ok(legal(game).includes('e5d6'));
  assert.ok(!legal(new Chess(positions.pin.fen.replace(' K ',' - '))).includes('e1g1'));
  assert.deepEqual(legal(new Chess('7k/P7/8/8/8/8/8/7K w - - 0 1')).filter(m=>m.startsWith('a7')),['a7a8b','a7a8n','a7a8q','a7a8r']);
});

test('all recorded decisions replay exactly with the same input, rules and opponent',async()=>{
  const replay=JSON.parse(readFileSync(new URL('replay.json',import.meta.url),'utf8'));
  assert.equal(replay.instructions,instructions);
  let calls=0;
  for(const exp of replay.experiments){
    assert.deepEqual(exp.boards.map(/** @param {any} b */ b=>b.mode),modes);
    for(const original of exp.boards){
      const game=board(original.mode,exp.position,exp.limit);
      for(const row of original.history){
        const next=await game.step(async(schema,input,prompt)=>{
          calls++;
          assert.equal(prompt,instructions);
          assert.deepEqual(JSON.parse(input),row.input);
          assert.deepEqual(schema,row.schema);
          return {response:{move:row.move},usage:row.usage};
        });
        assert.deepEqual({...next.history.at(-1),ms:row.ms},row);
      }
      assert.equal(game.snapshot().outcome,original.outcome);
      assert.equal(game.snapshot().fen,original.fen);
    }
  }
  assert.equal(calls,41);
});

test('opening replays, PGN and engine positions agree on every ply',()=>{
  const replay=JSON.parse(readFileSync(new URL('replay.json',import.meta.url),'utf8'));
  const pgn=readFileSync(new URL('games.pgn',import.meta.url),'utf8').replaceAll('\r','').trim().split(/\n\n(?=\[Event )/);
  const full=replay.experiments.find(/** @param {any} e */ e=>e.position==='opening');
  assert.equal(pgn.length,3);
  for(const [i,b] of full.boards.entries()){
    const review=replay.review.games[i];
    assert.equal(review.mode,b.mode);
    assert.equal(review.pgn,pgn[i]);
    const game=new Chess();
    game.loadPgn(pgn[i]);
    assert.ok(game.isCheckmate());
    assert.equal(game.fen(),b.fen);
    const plies=game.history({verbose:true});
    assert.deepEqual(plies.map(p=>p.after),b.history.flatMap(/** @param {any} h */ h=>h.black?[h.afterWhite,h.after]:[h.afterWhite]));
    assert.equal(review.scores.length,plies.length+1);
    for(const [j,p] of plies.entries())assert.ok(new Chess(p.before).moves().includes(review.scores[j].best));
  }
  assert.deepEqual(replay.review.games[1].scores,replay.review.games[2].scores);
  assert.equal(full.boards[1].history.length,10);
  assert.deepEqual(full.boards[1].history.map(/** @param {any} h */h=>h.afterWhite),full.boards[2].history.map(/** @param {any} h */h=>h.afterWhite));
});
