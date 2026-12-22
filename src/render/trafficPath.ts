import type { Framebuffer } from './framebuffer'
import type { Point } from './planetGeometry'
import { BLINK_PX, CRAFT_CLEAR_PX, CRAFT_INKS, CRAFT_TAIL_INKS, HULL_NOTCH_PX, HULL_PX, TAIL_FROM_PX } from './sceneTraffic.constants'

/* The one path a system-view craft is drawn on (LB-133 step 6), shared by the steady flow (sceneTraffic.ts) and the real trips (sceneTrips.ts): a quadratic arc between two drawn places, a craft at a share of it, and the pixel writer that keeps craft off the worlds. */

interface Path {
  ax: number
  ay: number
  cx: number
  cy: number
  bx: number
  by: number
  len: number
}

export const path: Path = { ax: 0, ay: 0, cx: 0, cy: 0, bx: 0, by: 0, len: 0 }
const c: Point = { x: 0, y: 0 }

/* A quadratic arc from A to B whose middle is pushed `bend` of its length to one side: away from the star at (sx, sy), or to the left of A to B when side is set. */
export function arc(ax: number, ay: number, bx: number, by: number, sx: number, sy: number, bend: number, side: boolean): void {
  const dx = bx - ax
  const dy = by - ay
  const len = Math.hypot(dx, dy)
  let nx = len > 0 ? -dy / len : 0
  let ny = len > 0 ? dx / len : 0
  const mx = (ax + bx) / 2
  const my = (ay + by) / 2
  if (!side && nx * (mx - sx) + ny * (my - sy) < 0) {
    nx = -nx
    ny = -ny
  }
  path.ax = ax
  path.ay = ay
  path.bx = bx
  path.by = by
  path.cx = mx + nx * bend * len
  path.cy = my + ny * bend * len
  path.len = len
}

export function at(u: number, out: Point): Point {
  const v = 1 - u
  out.x = v * v * path.ax + 2 * v * u * path.cx + u * u * path.bx
  out.y = v * v * path.ay + 2 * v * u * path.cy + u * u * path.by
  return out
}

/* The worlds of the system being drawn, as drawn: no craft pixel falls on one or right beside it, so traffic never hides a world and a craft rises from behind its edge. */
const worlds: { x: number; y: number; r: number }[] = []
let worldCount = 0

export function clearWorlds(): void {
  worldCount = 0
}

export function addWorld(x: number, y: number, r: number): void {
  const w = (worlds[worldCount] ??= { x: 0, y: 0, r: 0 })
  w.x = Math.round(x)
  w.y = Math.round(y)
  w.r = r + CRAFT_CLEAR_PX
  worldCount++
}

function onWorld(px: number, py: number): boolean {
  for (let k = 0; k < worldCount; k++) {
    if (Math.hypot(px + 0.5 - worlds[k].x, py + 0.5 - worlds[k].y) < worlds[k].r) {
      return true
    }
  }
  return false
}

export function put(fb: Framebuffer, x: number, y: number, ink: number): number {
  const px = Math.floor(x)
  const py = Math.floor(y)
  if (px < 0 || py < 0 || px >= fb.width || py >= fb.height || onWorld(px, py)) {
    return 0
  }
  fb.set(px, py, ink)
  return 1
}

/* Where the last craftAt put the craft's head (NaN when it drew none: hidden at a body, or only the body's edge blinking). */
export const head: Point = { x: Number.NaN, y: Number.NaN }

/* The hull with its head at (hx, hy) and the unit vector (dx, dy) toward its tail: a swept dart HULL_PX long, its nose and spine bright and its two wings opening HULL_PX - 1 to either side, read pixel by pixel in the craft's own frame so no heading leaves a hole. */
function hullAt(fb: Framebuffer, hx: number, hy: number, dx: number, dy: number): number {
  const ox = Math.floor(hx)
  const oy = Math.floor(hy)
  let n = 0
  for (let j = -HULL_PX; j <= HULL_PX; j++) {
    for (let i = -HULL_PX; i <= HULL_PX; i++) {
      const back = i * dx + j * dy
      const side = Math.abs(j * dx - i * dy)
      if (back < -0.5 || back >= HULL_PX - 0.5 || side > back + 0.5 || back - side > HULL_NOTCH_PX) {
        continue
      }
      n += put(fb, ox + i, oy + j, back + side < 1.2 ? CRAFT_INKS[0] : CRAFT_INKS[1])
    }
  }
  return n
}

/* One craft at u along the path, flying toward B (toward A when `back`): its hull and a tail behind it stepping down CRAFT_TAIL_INKS. Not drawn within `endA` px of A or `endB` px of B, where it would sit on a body: there the body's edge blinks for the first and last BLINK_PX of the trip instead. */
export function craftAt(fb: Framebuffer, u: number, back: boolean, endA: number, endB: number): number {
  const len = Math.max(1, path.len)
  const fromA = u * len
  const fromB = (1 - u) * len
  head.x = Number.NaN
  head.y = Number.NaN
  if (fromA < endA || fromB < endB) {
    const atA = fromA < endA
    if ((atA ? endA - fromA : endB - fromB) <= BLINK_PX) {
      at(atA ? (endA + CRAFT_CLEAR_PX) / len : 1 - (endB + CRAFT_CLEAR_PX) / len, c)
      return put(fb, c.x, c.y, CRAFT_INKS[1])
    }
    return 0
  }
  let n = 0
  const dir = back ? 1 : -1
  for (let k = CRAFT_TAIL_INKS.length - 1; k >= 0; k--) {
    const t = u + (dir * (k + TAIL_FROM_PX)) / len
    if (t > 0 && t < 1 && t * len >= endA && (1 - t) * len >= endB) {
      at(t, c)
      n += put(fb, c.x, c.y, CRAFT_TAIL_INKS[k])
    }
  }
  at(Math.min(1, Math.max(0, u + (dir * TAIL_FROM_PX) / len)), c)
  const bx = c.x
  const by = c.y
  at(u, c)
  head.x = c.x
  head.y = c.y
  const m = Math.hypot(bx - c.x, by - c.y) || 1
  return n + hullAt(fb, c.x, c.y, (bx - c.x) / m, (by - c.y) / m)
}
