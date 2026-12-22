import { finish, newFb, Sheet, todayGlobe, slotOf, LIGHT } from './lib'
import { STAGE } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/systems/civ/config'
import { NEUTRAL_LOOK } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/surface/look'
import { applyImpacts } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/surface'
import { CloseGlobe } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/render/closeGlobe'
import { moonSurface } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/surface/moons'
const s = new Sheet(6 * 250 + 60, 1480)
s.say('TODAY: LIFE 0 1 3 5 7 / PEOPLE BY STAGE (DAY, NIGHT) / RUINS', 10, 14, 3)
const row = (r: number, cap: string, f: (fb: any, c: number, x: number) => void) => { const fb = newFb(740, 122); for (let c = 0; c < 5; c++) f(fb, c, 74 + c * 148); s.put(finish(fb, 2), 0, 60 + r * 250); s.say(cap, 4, 64 + r * 250, 2) }
row(0, 'LIFE 0,1,3,5,7', (fb, c, x) => todayGlobe(fb, x, 60, { cls: 'temperate', seed: 115, R: 56, look: { ...NEUTRAL_LOOK, life: [0,1,3,5,7][c] } }))
row(1, 'ICE LIFE 0,1,4,5,7', (fb, c, x) => todayGlobe(fb, x, 60, { cls: 'icy-ocean', seed: 115, R: 56, look: { ...NEUTRAL_LOOK, life: [0,1,4,5,7][c] } }))
const civ = (stage: number, cover: number) => ({ stage, hue: 3, cover, mode: 0, ice: false, colony: false })
const st = [STAGE.settled, STAGE.worldwide, STAGE.spacefaring, STAGE.starfaring, STAGE.ended]
row(2, 'PEOPLE, DAY: SETTLED..STARFARING, ENDED', (fb, c, x) => todayGlobe(fb, x, 60, { cls: 'temperate', seed: 115, R: 56, look: { ...NEUTRAL_LOOK, life: 7, civ: civ(st[c], [0.15,0.35,0.45,0.55,0.4][c]) } }))
row(3, 'PEOPLE, NIGHT', (fb, c, x) => todayGlobe(fb, x, 60, { cls: 'temperate', seed: 115, R: 56, light: { x: 0.9, y: 0.9 }, look: { ...NEUTRAL_LOOK, life: 7, civ: civ(st[c], [0.15,0.35,0.45,0.55,0.4][c]) } }))
row(4, 'IMPACTS: FRESH, 1 DAY, OLD / MOONS', (fb, c, x) => {
  const slot = slotOf({ cls: c === 3 ? 'gas-giant' : c === 4 ? 'temperate' : 'barren', seed: 115, R: 56 })
  if (c < 3) { const base = slot.current!; const hit = applyImpacts(base, [{ lat: 0.5, lon: 1.2, radiusCells: 7, time: 0 }, { lat: 0.1, lon: 2.2, radiusCells: 4, time: 0 }], [2, 60, 900][c], 60); (slot as any).surface = hit; }
  else { const m = moonSurface({ xm: 0.1, radiusEarth: 0.3 } as never, c === 3 ? 'gas-giant' : 'temperate', 77 + c, c); (slot as any).surface = m; (slot as any).climate = null }
  const g = new CloseGlobe(); g.settle(slot, 56); g.draw(fb, x, 60, 56, slot, LIGHT, 40) })
row(5, 'SMALL: R 6 10 14 20 28', (fb, c, x) => { ['temperate','desert','gas-giant','barren'].forEach((cls, i) => todayGlobe(fb, x - 40 + (i % 2) * 70, 30 + (i >> 1) * 60, { cls: cls as never, seed: 115, R: [6,10,14,20,28][c] })) })
await s.save('inv-states.png')
