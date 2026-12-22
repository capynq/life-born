import { BAYER4 } from '../dither'
import { DECK_ROW, KEPT_ROWS, MATERIALS, ROW_COUNT } from './materials.constants'
import { LIGHT_POWER, LIGHT_SCALE, STEP_DITHER } from './reliefShade.constants'

/* What the shaders of a lit world look up instead of working out for each pixel (LB-134). */
export const LIGHT_BUCKETS = 256
/* Brightness by leaned light, from well past dark (where it is none) to well past full, so no pixel has to ask. */
export const LEAN_REACH = 3
export const POWER = Float32Array.from({ length: LIGHT_BUCKETS * LEAN_REACH * 2 }, (_, i) => Math.max(0, i / LIGHT_BUCKETS - LEAN_REACH) ** LIGHT_POWER * LIGHT_SCALE)
export const DITHER = BAYER4.map((b) => STEP_DITHER * (1 - b))
export const RELIEF_OF = new Float32Array(ROW_COUNT)
export const WATER_OF = new Uint8Array(ROW_COUNT)
MATERIALS.forEach((m, row) => {
  RELIEF_OF[row] = m.relief / 127
  WATER_OF[row] = m.water ? 1 : 0
})
for (const { row, relief } of KEPT_ROWS) {
  RELIEF_OF[row] = relief / 127
}
/* A deck's own height is in its bake (groundDeck.ts), and how hard its light leans on it in its look (DECK_STRENGTH). */
RELIEF_OF.fill(1 / 127, DECK_ROW, ROW_COUNT)
