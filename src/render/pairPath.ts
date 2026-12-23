import { pairPathOf, type PairPath, type PairShape } from '../systems/pairOrbit'
import { bayer } from './dither'
import type { Framebuffer } from './framebuffer'
import { groundPut } from './groundPut'
import { PAIR_CENTRE_FROM_PX, PAIR_CENTRE_INK, PAIR_PATH_CLEAR_PX, PAIR_PATH_INK, PAIR_PATH_LEAST_PX, PAIR_PATHS_KEPT, PAIR_TRAIL, PAIR_TRAIL_HOT, PAIR_TRAIL_HOT_INK, PAIR_TRAIL_INK, PAIR_TRAIL_WHOLE } from './pairPath.constants'
import type { PairReach } from './pairMotion'

const TAU = 2 * Math.PI
const kept = new Map<string, PairPath>()

function pathOf({ e, omega }: PairShape): PairPath {
  const key = `${e.toFixed(4)}|${omega.toFixed(4)}`
  const had = kept.get(key)
  if (had !== undefined) {
    return had
  }
  if (kept.size >= PAIR_PATHS_KEPT) {
    kept.clear()
  }
  const path = pairPathOf(e, omega)
  kept.set(key, path)
  return path
}

export interface PairPathDraw {
  /* The common centre on screen, and the path as it is drawn at `ppw` art pixels a world unit (pairShapeAt). */
  cx: number
  cy: number
  shape: PairShape
  ppw: number
  mean: number
  discs: PairReach
  /* The share of the turn that is drawn (pairMotion `run`): as it falls the whole line lights up in the trail's stead. */
  run: number
  alpha: number
}

/* The true paths of both stars, and the point they share. Each line is its star's own, faster where it is near: the bright part is the same span of time all the way round. */
export function drawPairPaths(fb: Framebuffer, d: PairPathDraw): void {
  if (d.alpha <= 0) {
    return
  }
  const long = d.shape.a * d.ppw
  const path = pathOf(d.shape)
  drawPath(fb, d, path, -d.shape.shareA * long, d.discs.a, 0)
  drawPath(fb, d, path, (1 - d.shape.shareA) * long, d.discs.b, 1)
  if (long * (1 - d.shape.e) >= PAIR_CENTRE_FROM_PX) {
    const x = Math.round(d.cx)
    const y = Math.round(d.cy)
    for (const [dx, dy] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]]) {
      groundPut(fb, x + dx, y + dy, PAIR_CENTRE_INK, d.alpha)
    }
  }
}

function drawPath(fb: Framebuffer, { cx, cy, mean, run, alpha }: PairPathDraw, path: PairPath, k: number, disc: number, phase: number): void {
  if (Math.abs(k) < PAIR_PATH_LEAST_PX) {
    return
  }
  const ox = Math.round(cx)
  const oy = Math.round(cy)
  const now = mean / TAU
  const last = path.x.length - 1
  const lit = 1 - run
  let star = 0
  let near = Infinity
  for (let i = 0; i < last; i++) {
    const off = Math.abs(path.mean[i] / TAU - now - Math.round(path.mean[i] / TAU - now))
    if (off < near) {
      near = off
      star = i
    }
  }
  const sx = path.x[star] * k
  const sy = path.y[star] * k
  const clear = disc + PAIR_PATH_CLEAR_PX
  let lastX = Number.NaN
  let lastY = Number.NaN
  for (let i = 0; i < last; i++) {
    const ax = path.x[i] * k
    const ay = path.y[i] * k
    const bx = path.x[i + 1] * k
    const by = path.y[i + 1] * k
    if (Math.max(ax, bx) + ox < 0 || Math.max(ay, by) + oy < 0 || Math.min(ax, bx) + ox > fb.width || Math.min(ay, by) + oy > fb.height) {
      continue
    }
    const behind = now - path.mean[i] / TAU
    const bright = Math.max(1 - (behind - Math.floor(behind)) / PAIR_TRAIL, lit)
    const steep = Math.abs(by - ay) > Math.abs(bx - ax)
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay))))
    for (let j = 0; j < steps; j++) {
      const x = Math.round(ax + ((bx - ax) * j) / steps)
      const y = Math.round(ay + ((by - ay) * j) / steps)
      if ((x === lastX && y === lastY) || Math.hypot(x - sx, y - sy) < clear) {
        continue
      }
      lastX = x
      lastY = y
      if (bright > 0) {
        const hot = bright > PAIR_TRAIL_HOT && lit < bright
        groundPut(fb, ox + x, oy + y, hot ? PAIR_TRAIL_HOT_INK : bright > PAIR_TRAIL_WHOLE || bright > bayer(ox + x, oy + y) ? PAIR_TRAIL_INK : PAIR_PATH_INK, alpha)
      } else if ((((steep ? y : x) + phase) & 1) === 0) {
        groundPut(fb, ox + x, oy + y, PAIR_PATH_INK, alpha)
      }
    }
  }
}
