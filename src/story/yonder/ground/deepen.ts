import type { Picture } from '../../../render/closer/light/picture'
import { M } from '../../../render/closer/mats.constants'
import type { Albedo } from '../../../render/closer/light/lut'
import { hash, wrap } from '../../base/math'
import { BAND, DARKER, DEEP, LIGHT, NIGHT, RAGGED } from '../yonder.constants'

/* Stuffs no bare land has: the darker shades of its rock, down to where no light comes. */
const SHADES = [M.crane, M.rubble, M.char, M.ash] as const

/* Whatever lies below the ground is darker the deeper it is, in ragged bands of rock. */
export function deepen(p: Picture): void {
  const { w, high, mat } = p
  for (let o = 0; o < high.length; o++) {
    if (high[o] >= 0) {
      continue
    }
    const col = o % w
    const lean = Math.sin(col / BAND.long.every) * BAND.long.by + Math.sin(col / BAND.short.every + 2) * BAND.short.by
    const down = -high[o] / DEEP.floor + (hash((col >> 1) * 4099 + (high[o] >> 1), 3) - 0.5) * RAGGED
    const band = wrap(-high[o] + lean, BAND.high) < BAND.dark ? BAND.by : 0
    const shade = DARKER.filter((from) => down + band >= from).length - 1
    mat[o] = shade < 0 ? mat[o] : SHADES[shade]
  }
}

/* The colours of those shades, from the rock of the place. */
export function darkRock(stuff: Albedo): void {
  SHADES.forEach((mat, k) => {
    for (let c = 0; c < 3; c++) {
      const rock = stuff[M.rockC * 3 + c]
      stuff[mat * 3 + c] = Math.round(NIGHT[c] + (rock - NIGHT[c]) * LIGHT[k])
    }
  })
}
