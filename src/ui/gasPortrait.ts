import { noise3 } from '../render/deathNoise'
import { bayer } from '../render/dither'
import { PALETTE_RGB, RAMP } from '../render/palette'
import { isRockyDust } from '../features/rockyDust'
import { hash32 } from '../sim/rng'
import { GAS_PICTURE as P } from './gasPortrait.constants'

const GAS_SALT = 0x6a5c10

/* The card's picture of a gas cloud (LB-135): billows in the colours the map gives gas (the browns for rocky dust), the shape from the cloud's id. Outside it the picture stays clear. */
export function renderGasPortrait(id: number, px: Uint8ClampedArray, art: number): void {
  const ramp = isRockyDust(id) ? RAMP.rockyDust : RAMP.dust
  const salt = hash32(id, GAS_SALT)
  const half = art / 2
  for (let y = 0; y < art; y++) {
    for (let x = 0; x < art; x++) {
      const u = (x + 0.5 - half) / half
      const v = (y + 0.5 - half) / half
      const coarse = noise3(u * P.coarse + 8, v * P.coarse + 8, 0.5, salt)
      const fine = noise3(u * P.fine + 8, v * P.fine + 8, 3.5, salt >>> 7)
      const gas = P.reach - Math.hypot(u, v) + (coarse - 0.5) * P.billow + (fine - 0.5) * P.fineShare - P.edge
      if (gas <= 0 || gas / P.edge < bayer(x, y)) {
        continue
      }
      const tone = Math.min(ramp.length - 1, gas * P.depth * (0.4 + fine) * ramp.length)
      const step = Math.min(ramp.length - 1, Math.floor(tone) + (tone % 1 > bayer(x, y) ? 1 : 0))
      const at = (y * art + x) * 4
      const ink = ramp[step] * 3
      px[at] = PALETTE_RGB[ink]
      px[at + 1] = PALETTE_RGB[ink + 1]
      px[at + 2] = PALETTE_RGB[ink + 2]
      px[at + 3] = 255
    }
  }
}
