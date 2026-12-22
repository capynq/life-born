import { newFb, slotOf, LIGHT } from './lib'
import { bake2, level } from './bake2'
import { drawWorld2 } from './shade3'
import { CloseGlobe } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/render/closeGlobe'
const fb = newFb(500, 500)
const med = (n: number, f: (i: number) => void): string => { const v: number[] = []; for (let i = 0; i < n; i++) { const t = performance.now(); f(i); v.push(performance.now() - t) } v.splice(0, n >> 2); return v.sort((p, q) => p - q)[v.length >> 1].toFixed(2) }
for (const cls of ['temperate','desert','barren','lava','icy-ocean','gas-giant'] as const) for (const W of [256, 512, 1024]) console.log(cls, 'bake W', W, med(7, () => { bake2({ cls, seed: 225, R: 56, name: 'W225' }, { W, clouds: false }) }), 'ms; slot part', W === 256 ? med(7, () => { slotOf({ cls, seed: 225, R: 56 }) }) : '')
for (const [seed, tag] of [[225, 'no ring'], [218, 'ring']] as const) for (const R of [56, 112, 240]) { const a = { cls: 'gas-giant' as const, seed, R, name: 'W' + seed }, slot = slotOf(a), b = level(bake2(a), R), g = new CloseGlobe(); g.settle(slot, R); console.log(tag, !!slot.current!.rings, R, 'today', med(160, (i) => g.draw(fb, 250, 250, R, slot, LIGHT, 40, { viewLon: i * 0.05 })), 'new', med(160, (i) => drawWorld2(fb, 250, 250, R, b, { light: LIGHT, rot: i * 0.01 }))) }
