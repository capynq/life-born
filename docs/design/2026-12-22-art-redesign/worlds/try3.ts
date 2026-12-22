import { finish, newFb, Sheet, todayGlobe, slotOf, type GlobeAsk } from './lib'
import { bake2, level } from './bake2'
import { drawWorld2 } from './shade2'
import { NEUTRAL_LOOK } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/surface/look'
import { STAGE } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/systems/civ/config'
const R = 56, D = 124
const rows: GlobeAsk[][] = [
 [0,1,3,5,7].map((life) => ({ cls: 'temperate', seed: 115, R, look: { ...NEUTRAL_LOOK, life } })) as never,
 [0,1,3,5,7].map((life) => ({ cls: 'icy-ocean', seed: 115, R, look: { ...NEUTRAL_LOOK, life } })) as never,
 [0,1,2,3,4].map((stage) => ({ cls: 'temperate', seed: 115, R, light: { x: 0.95, y: 0.3 }, look: { ...NEUTRAL_LOOK, life: 7, civ: { stage: [STAGE.settled, STAGE.worldwide, STAGE.spacefaring, STAGE.starfaring, STAGE.ended][stage], hue: 3, cover: [0.15,0.35,0.45,0.55,0.4][stage], mode: 0, ice: false, colony: false } } })) as never,
]
const s = new Sheet(rows.length * 2 * D * 2, 5 * D * 2)
rows.forEach((row, r) => { const A = newFb(5 * D, D), B = newFb(5 * D, D); row.forEach((a, c) => { const x = D * (c + 0.5); todayGlobe(A, x, D / 2, a); const slot = slotOf(a); drawWorld2(B, x, D / 2, R, level(bake2(a), R), { light: a.light ?? { x: -0.8, y: -0.6 }, rot: 40 / slot.day, axial: slot.tilt, season: slot.orbitSeasonAt(40) }) }); s.put(finish(A, 2), 0, r * 4 * D); s.put(finish(B, 2), 0, r * 4 * D + 2 * D) })
await s.save('try3.png')
