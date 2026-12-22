import { newFb, slotOf, LIGHT } from './lib'
import { bake2, level } from './bake2'
import * as A from './shade2'
import * as B from './shade3'
for (const cls of ['temperate','barren','gas-giant'] as const) { const b = level(bake2({ cls, seed: 129, R: 56 }), 56), p = newFb(300,300), q = newFb(300,300); A.drawWorld2(p,150,150,56,b,{light:LIGHT,rot:.3}); B.drawWorld2(q,150,150,56,b,{light:LIGHT,rot:.3}); let d=0; for (let i=0;i<p.pixels.length;i++) if (p.pixels[i]!==q.pixels[i]) d++; console.log(cls,'different px',d) }
