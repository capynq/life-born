import { newFb, slotOf, LIGHT } from './lib'
import { CloseGlobe } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/render/closeGlobe'
import { cloudCover } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/surface'
const fb = newFb(500, 500)
for (const cls of ['temperate', 'desert', 'gas-giant'] as const) for (const R of [10, 56, 112, 240]) {
  const slot = slotOf({ cls, seed: 115, R }); const g = new CloseGlobe(); const t0 = performance.now(); g.settle(slot, R); const bake = performance.now() - t0
  for (let i = 0; i < 40; i++) g.draw(fb, 250, 250, R, slot, LIGHT, 40, { viewLon: i * 0.05 })
  const t = performance.now(); for (let i = 0; i < 100; i++) g.draw(fb, 250, 250, R, slot, LIGHT, 40, { viewLon: 3 + i * 0.05 })
  console.log(cls, R, 'draw ms', ((performance.now() - t) / 100).toFixed(2), 'bake ms', bake.toFixed(0)) }
const s = slotOf({ cls: 'temperate', seed: 115, R: 50 }); const t = performance.now(); for (let i = 0; i < 40; i++) cloudCover(s.current!, s.climateMap!, i * 3, 60); console.log('cloudCover ms', ((performance.now() - t) / 40).toFixed(2))
