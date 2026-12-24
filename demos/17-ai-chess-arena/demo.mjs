// @ts-check
import {compare} from './arena.mjs';
for(const board of await compare('pin',3,null)){
  const first=board.history[0];
  console.log(board.mode,first.move,first.effect);
}
