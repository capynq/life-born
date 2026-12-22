import { finish, newFb, Sheet, todayGlobe, slotOf, type GlobeAsk } from './lib'
import { bake2, level } from './bake2'
import { drawWorld2 } from './shade2'
import { NEUTRAL_LOOK } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/surface/look'
const D = 124, R = 56, s = new Sheet(3 * 2 * D * 2, 5 * D * 2)
;[[115,3],[101,3],[129,2]].forEach(([seed, stage], r) => { const A = newFb(5 * D, D), B = newFb(5 * D, D); for (let c = 0; c < 5; c++) { const a: GlobeAsk = { cls: 'temperate', seed, R, light: { x: 0.7, y: 0.5 }, time: 20 * c, look: { ...NEUTRAL_LOOK, life: 7, civ: { stage, hue: 3, cover: 0.45, mode: 0, ice: false, colony: false } as never } }; const x = D * (c + 0.5); const slot = slotOf(a); a.time = slot.day * c / 5; todayGlobe(A, x, 62, a); drawWorld2(B, x, 62, R, level(bake2(a), R), { light: a.light!, rot: c / 5, axial: slot.tilt, season: slot.orbitSeasonAt(a.time) }) } s.put(finish(A, 2), 0, r * 4 * D); s.put(finish(B, 2), 0, r * 4 * D + 2 * D) })
await s.save('try4.png')
