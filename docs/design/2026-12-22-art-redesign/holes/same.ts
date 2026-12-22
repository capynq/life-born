/* Hash of every variant at four sizes and twelve moments: run before and after a speed change. */
import { frame } from './view'
import { drawHole } from './nh'
import { drawNeutron } from './nn'
import { HOLES, STARS } from './variants'
let h = 2166136261; const add = (p: any, e: any): void => { for (const c of p) h = Math.imul(h ^ c, 16777619); for (const c of e) h = Math.imul(h ^ Math.round(c * 1e4), 16777619) }
for (let i = 0; i < 12; i++) { for (const v of HOLES) for (const r of [2.7, 5, 10, 24]) { const f = frame(300, 200, (fb) => drawHole(fb, 150, 100, v.make(r, i / 2 + 0.13))); add(f.pixels, f.emissive) } for (const v of STARS) for (const r of [1, 3.4, 5, 14]) { const f = frame(300, 200, (fb) => drawNeutron(fb, 150, 100, v.make(r, i / 2 + 0.13))); add(f.pixels, f.emissive) } }
console.log((h >>> 0).toString(16))
