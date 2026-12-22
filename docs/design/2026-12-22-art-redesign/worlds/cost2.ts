import { newFb, slotOf, LIGHT } from './lib'
import { bake2, level, clouds2 } from './bake2'
import { drawWorld2 } from './shade2'
import { thumbOf, drawTiny } from './tiny'
import { CloseGlobe } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/render/closeGlobe'
import { disc } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/render/planetPrimitives'
const fb = newFb(500, 500)
for (const cls of ['temperate', 'desert', 'barren', 'gas-giant'] as const) { const a = { cls, seed: 115, R: 56 }; bake2(a); const t0 = performance.now(); const b = bake2(a); const bk = performance.now() - t0
  for (const R of [10, 56, 112, 240]) { const slot = slotOf({ cls, seed: 115, R }), g = new CloseGlobe(); g.settle(slot, R); const l = level(b, R); const med = (f: (i: number) => void): string => { const v: number[] = []; for (let i = 0; i < 160; i++) { const t = performance.now(); f(i); v.push(performance.now() - t) } return v.slice(40).sort((p, q) => p - q)[60].toFixed(2) }
    const n = med((i) => drawWorld2(fb, 250, 250, R, l, { light: LIGHT, rot: i * 0.01 })), o = med((i) => g.draw(fb, 250, 250, R, slot, LIGHT, 40, { viewLon: i * 0.05 })); console.log(cls, 'R', R, 'today', o, 'new', n, 'bake', bk.toFixed(0)) } }
const s = performance.now(); for (let i = 0; i < 5; i++) clouds2(115 + i, 0.4, 'temperate'); console.log('cloud map', ((performance.now() - s) / 5).toFixed(1))
const th = thumbOf(level(bake2({ cls: 'temperate', seed: 115, R: 56 }), 20)); for (let k = 0; k < 2; k++) { let t = performance.now(); for (let i = 0; i < 20000; i++) drawTiny(fb, 250, 250, 4, th, 1, 1, i * 0.001); const a = performance.now() - t; t = performance.now(); for (let i = 0; i < 20000; i++) disc(fb, 250, 250, 4, 5, 6, 0.5, 1); console.log('r4 planet us: new', (a / 20).toFixed(1), 'today', ((performance.now() - t) / 20).toFixed(1)) }
