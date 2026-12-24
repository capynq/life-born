import { hash32 } from '../sim/rng'
import type { Framebuffer } from './framebuffer'
import { BLUE, OLD_DEEP, OLD_PALE, POINT_SALT, POINTS_IN_PX, POINTS_OUT_PX } from './galaxyForm.constants'
import { smooth } from './galaxyShape'
import { bulgeTilt, type Raise, type StampLayer, type StampLook } from './galaxyStamp'

/* The handover from paint to real stars (LB-134): as a galaxy opens, its paint breaks into points of the same light at the same places, and the points go one by one, in a fixed order, as the stars themselves arrive. */
export function pointsShareAt(diameterPx: number): number {
  return smooth(POINTS_IN_PX[0], POINTS_IN_PX[1], diameterPx) * (1 - smooth(0, 1, Math.log(Math.max(1, diameterPx) / POINTS_OUT_PX[0]) / Math.log(POINTS_OUT_PX[1] / POINTS_OUT_PX[0])))
}

export function drawPoints(fb: Framebuffer, layer: StampLayer, look: StampLook, cx: number, cy: number, raise: Raise | null = null): number {
  const { points } = layer.sprite
  const { spec, q, angle } = layer
  const n = Math.round(points.count * look.alpha)
  const disc = spec.disc > 0
  const qb = bulgeTilt(disc, q)
  const ca = Math.cos(angle) * look.R
  const sa = Math.sin(angle) * look.R
  const ct = Math.cos(look.turn)
  const st = Math.sin(look.turn)
  const old = spec.shape.old === 1 ? OLD_DEEP : OLD_PALE
  const { pixels, width, height } = fb
  for (let k = 0; k < n; k++) {
    const u = points.a[k] * ct - points.b[k] * st
    const v = (points.a[k] * st + points.b[k] * ct) * (points.kind[k] === 2 ? qb : disc ? q : 1)
    const x = Math.floor(cx + u * ca - v * sa)
    const y = Math.floor(cy + u * sa + v * ca)
    if (x < 0 || y < 0 || x >= width || y >= height) {
      continue
    }
    const lift = (hash32(k, POINT_SALT) % 3) - 1
    const ink = points.kind[k] === 1 ? BLUE[Math.min(6, Math.max(2, Math.round(points.tone[k] * 6) + lift))] : old[Math.min(5, Math.max(1, Math.round(points.tone[k] * 5) + lift))]
    pixels[y * width + x] = raise !== null && raise.share * 16 > (k & 15) ? raise.inks[ink] : ink
  }
  return n
}
