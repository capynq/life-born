import { hash, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Beast } from '../../beasts/herd/beast'
import type { Here, Standing } from '../../land/here'
import { BLADES } from './paint.constants'

/* What stands about one that goes low bends away before it and closes behind: the colour of the ground there, a little lighter. */
export function standingGrass(p: Screen, here: Here, who: Beast, t: number, winds: number): Standing[] {
  const { crouch } = who.pose
  const [x, y] = [here.x(who.col), here.y(who.row, who.col)]
  if (crouch < 0.3 || who.up > 0 || x < -20 || y < -9 || x > p.w + 20 || y > p.h + 9 || here.wet(who.col, who.row) > 0) {
    return []
  }
  const stirs = Math.min(1, 0.25 + who.speed / 12 + winds)
  return [{
    row: who.row + 0.6,
    paint: () => {
      const { x: sx, y: sy, wide, deep, high, sways, lighter } = BLADES
      const [c0, r0] = [Math.floor((who.col - wide) / sx), Math.floor((who.row + 0.5) / sy)]
      for (let r = r0; r <= r0 + deep / sy; r++) {
        for (let c = c0; c <= c0 + (wide * 2) / sx; c++) {
          const own = hash(c * 7919 + r, 443)
          const at = { col: (c + own) * sx, row: (r + hash(c * 7919 + r, 449)) * sy }
          const near = 1 - Math.abs(at.col - who.col) / wide
          if (own < 0.25 || near <= 0 || here.wet(at.col, at.row) > 0) {
            continue
          }
          const [bx, by] = [here.x(at.col), here.y(at.row, at.col)]
          const tall = high * crouch * Math.min(1, near * 1.8) * (0.55 + 0.45 * own)
          const leans = (Math.sign(at.col - who.col) * 0.9 + Math.sin(t * sways * (0.8 + own * 0.4) + c) * 1.1) * stirs
          const ink = groundInk(p, bx, by, lighter + own * 0.24)
          if (ink !== null) {
            p.spread(bx - 3, by - tall, bx + 3, by, 0.9, (X, Y) => (Math.abs(X - bx - leans * ((by - Y) / tall) ** 2 * 1.6) < 0.5 ? ink : null))
          }
        }
      }
    },
  }]
}

/* What the ground shows there now. */
function groundInk(p: Screen, x: number, y: number, much: number): RGB | null {
  const { w, h, fine, px32 } = p
  const [i, j] = [Math.round(x), Math.round(y) + 3]
  if (i < 0 || j < 0 || i >= w || j >= h) {
    return null
  }
  const c = px32[j * fine * w * fine + i * fine]
  return [Math.min(255, (c & 255) * much), Math.min(255, ((c >>> 8) & 255) * much), Math.min(255, ((c >>> 16) & 255) * much)]
}
