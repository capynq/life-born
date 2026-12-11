import { limbDarkeningOf } from '../render/closeStarLook'
import { rampFor } from '../render/closeStar'
import { C } from '../render/palette'
import { DARK_FROM, DARK_PRICK_INKS, DARK_RIM, DARK_RIM_INKS, DISC_DIM, DISC_FULL, DISC_TEMP_K } from '../render/swarmDisc.constants'
import { bayer, paletteRgb, put, rampColour, speckle } from './portraitPaint'
import type { StarLook } from './starPortrait'

/* The card portrait of a swarmed star (W5), as its close-up draws it: dimmer and redder by the share caught, with the swarm as dark specks on the disc (SPECKS a pixel by DISC_FULL), and from DARK_FROM on a dark sphere with a red rim and a few pinpricks of light. Its faint halo is cut as the map's is. */
const SURFACE_LEVEL = 0.82
const SPECKS = 0.45
const PRICKS = 0.012
const HALO = 0.18
const HALO_CUT = 0.9
const KEY_STEPS = 20

export function swarmKey(swarm: number | undefined): number {
  return swarm === undefined || !(swarm > 0) ? 0 : 1 + Math.round(Math.min(1, swarm) * KEY_STEPS)
}

export function paintSwarmed(look: StarLook, swarm: number, px: Uint8ClampedArray, art: number, cx: number, cy: number, radius: number, k: number): void {
  const share = Math.min(1, swarm)
  const t = Math.min(1, share / DISC_FULL)
  const tempK = look.tempK + (DISC_TEMP_K - look.tempK) * t
  const ramp = rampFor(tempK)
  const limbU = limbDarkeningOf(tempK, look.kind === 'giant')
  const dark = share >= DARK_FROM
  const halo = paletteRgb(dark ? C.starDeepRed : ramp[ramp.length - 2])
  const rims = DARK_RIM_INKS.length - 1
  for (let y = 0; y < art; y++) {
    for (let x = 0; x < art; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy)
      const i = (y * art + x) * 4
      if (d >= radius) {
        if (d < radius + 5 * k) {
          put(px, i, halo, (1 - (d - radius) / (5 * k)) ** 2 * HALO * (1 - HALO_CUT * share) * (bayer(x, y) > 0.5 ? 1 : 0.6))
        }
        continue
      }
      const u = d / radius
      const h = speckle(x * 3 + 1, y * 5 + 2)
      if (dark) {
        const rim = 1 - (1 - u) / DARK_RIM
        if (rim > 0) {
          const level = rim * rims
          const step = Math.floor(level)
          put(px, i, paletteRgb(DARK_RIM_INKS[Math.min(rims, level - step > bayer(x, y) ? step + 1 : step)]), 1)
        } else if (h < PRICKS * (1.1 - share) * 10) {
          put(px, i, paletteRgb(DARK_PRICK_INKS[h < PRICKS ? 1 : 0]), 1)
        } else {
          put(px, i, paletteRgb(0.25 * (1 - u) > bayer(x, y) ? C.maroon : C.void), 1)
        }
        continue
      }
      if (h < SPECKS * t) {
        put(px, i, paletteRgb(C.void), 1)
        continue
      }
      const mu = Math.sqrt(1 - u * u)
      put(px, i, rampColour(ramp, (1 - limbU * (1 - mu)) * SURFACE_LEVEL * (1 - DISC_DIM * t), x, y), 1)
    }
  }
}
