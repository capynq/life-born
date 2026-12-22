import { finish, newFb, Sheet, todayGlobe, LIGHT, slotOf, type GlobeAsk } from './lib'
import { bake2, level } from './bake2'
import { drawWorld2 } from './shade2'
import { TAU } from './bake2'
const groups: Record<string, string[]> = { solid: ['desert','barren','frozen','icy-ocean','lava'], living: ['temperate','ocean','super-earth'], giants: ['gas-giant','hot-jupiter','ice-giant','sub-neptune','greenhouse'] }
const which = process.argv[2] ?? 'solid', R = 56
const CL = groups[which]
const s = new Sheet(CL.length * 2 * 246, 1480)
let bk = 0
CL.forEach((cls, r) => { const A = newFb(740, 122), B = newFb(740, 122)
  for (let c = 0; c < 5; c++) { const ask: GlobeAsk = { cls: cls as never, seed: 101 + c * 7, R, name: `W${c}${cls}` }; const x = 74 + c * 148
    todayGlobe(A, x, 61, ask); const t = performance.now(); const b = bake2(ask); bk = performance.now() - t
    const slot = slotOf(ask); drawWorld2(B, x, 61, R, level(b, R), { light: LIGHT, rot: 40 / slot.day, axial: slot.tilt, season: slot.orbitSeasonAt(40) }) }
  console.log(cls, 'bake', bk.toFixed(0)); s.put(finish(A, 2), 0, r * 492); s.put(finish(B, 2), 0, r * 492 + 246); s.say(cls, 4, r * 492 + 4, 2) })
await s.save(`try-${which}.png`); void TAU
