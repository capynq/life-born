import { clamp, hash, packed, TAU, type RGB } from '../../../base/math'
import { between } from '../../../base/tint'
import { FORE } from '../../../land/ground/ground.constants'
import { rimmed } from '../../../land/near/fineHull'
import type { NearScreen, Sheet } from '../../../land/near/nearScreen'
import type { Boat } from '../boats'
import { BOAT, EDGE, HAFT, HULL, PADDLE, RIDE, ROD, SHADE } from '../folk.constants'
import type { Looks } from '../looks'
import { DUGOUT, SITTER } from './villager.constants'

/* Her sheet reaches so many cells to each side. */
const REACH = BOAT.half + 3

/* Her hull as it lies, drawn anew only when she turns or is seen from nearer. */
interface Lying {
  key: string
  sheet: Sheet
}

const lying = new WeakMap<Boat, Lying>()

/* Her ends curve up. */
const lifted = (k: number): number => DUGOUT.lift * clamp((Math.abs(k) - BOAT.half + RIDE.ends * 1.6) / (RIDE.ends * 1.6)) ** 2

/* The ink of a place about her middle seen from above, hollow or rim; null beside her. */
function topAt(way: number, x: number, y: number, fine: number): RGB | null {
  const [c, s] = [Math.cos(way), Math.sin(way)]
  const v = (y + lifted(c * x + (s * y) / FORE)) / FORE
  const k = c * x + s * v
  const e = c * v - s * x
  const inside = Math.abs(k) > BOAT.half ? -1 : BOAT.wide * Math.sqrt(1 - (k / (BOAT.half + 0.6)) ** 2) - Math.abs(e)
  if (inside < 0) {
    return null
  }
  const grain = grainOf(e * fine * 0.8, k * 1.3)
  const rim = inside < DUGOUT.rim || Math.abs(k) > BOAT.half - RIDE.prow
  return rim ? between(HULL[0], DUGOUT.light, clamp(0.12 + grain * 2 - e * 0.05)) : between(HULL[1], HULL[2], clamp(0.3 + e * 0.16 + grain * 2))
}

const grainOf = (across: number, along: number): number => (hash(Math.floor(across) * 57 + Math.floor(along), 4) - 0.5) * DUGOUT.grain

/* Column by column from above: under the last point of her rim hangs her side. */
function hullOf(way: number, fine: number): Sheet {
  const w = REACH * 2 * fine
  const cells = new Uint32Array(w * w)
  for (let i = 0; i < w; i++) {
    let last = -Infinity
    for (let j = 0; j < w; j++) {
      const top = topAt(way, (i + 0.5) / fine - REACH, (j + 0.5) / fine - REACH, fine)
      last = top === null ? last : j
      const deep = (j - last) / fine / DUGOUT.high
      const ink = top ?? (deep <= 1 ? between(HULL[2], EDGE, clamp(deep * 0.55 + grainOf(deep * fine * 1.4, i / fine / 3))) : null)
      if (ink !== null) {
        cells[j * w + i] = packed(ink[0], ink[1], ink[2])
      }
    }
  }
  const sheet = { w, h: w, cells }
  rimmed(sheet, Math.max(1, Math.round(fine * 0.2)))
  return sheet
}

function paintHull(p: NearScreen, boat: Boat, x: number, y: number): void {
  const turn = Math.round((boat.way / TAU) * DUGOUT.ways)
  const way = (turn / DUGOUT.ways) * TAU
  const key = `${turn} ${p.fine}`
  const had = lying.get(boat)
  const { sheet } = had?.key === key ? had : { sheet: hullOf(way, p.fine) }
  lying.set(boat, { key, sheet })
  p.oval(x, y + DUGOUT.high + 0.6, Math.max(3, Math.abs(Math.cos(way)) * BOAT.half + 1.5), 1.6 + Math.abs(Math.sin(way)) * BOAT.half * FORE, 0.6, SHADE, 0.3)
  p.blit(x, y, -REACH * p.fine, -REACH * p.fine, sheet)
}

/* The rod bends a little where its line hangs; the paddle is broad at its end. */
function paintGear(p: NearScreen, { fishes, pace, t, way }: Boat, x: number, y: number): void {
  const side = Math.cos(way) >= 0 ? 1 : -1
  if (fishes) {
    const tip = { x: x + side * (2 + ROD.long), y: y - 4 - ROD.long * ROD.rise }
    limb(p, [x + side * 1.5, y - 3.6, tip.x, tip.y], 0.32, HAFT)
    limb(p, [tip.x, tip.y, tip.x, tip.y + ROD.line + 1 + Math.sin(t * ROD.dips) * ROD.dip], 0.1, ROD.ink)
    return
  }
  const swing = pace > RIDE.rows ? Math.sin(t * RIDE.beat) * PADDLE.swing : 0
  const i = Math.cos(way) * swing - Math.sin(way) * PADDLE.off
  const j = (Math.sin(way) * swing + Math.cos(way) * PADDLE.off) * FORE
  const at = (q: number): [number, number] => [x + i * q, y - 4 + (j + 6) * q]
  limb(p, [...at(0), ...at(1)], 0.36, HAFT)
  limb(p, [...at(PADDLE.blade / PADDLE.long), ...at(1.05)], 0.85, HULL[0])
}

/* A round stick from here to there with its dark line. */
function limb(p: NearScreen, [x0, y0, x1, y1]: [number, number, number, number], r: number, c: RGB): void {
  const line = r < 0.2 ? 0 : 1.4 / p.fine
  const all = r + line + 0.5
  const long = (x1 - x0) ** 2 + (y1 - y0) ** 2
  const dark = between(c, EDGE, 0.4)
  p.spread(Math.min(x0, x1) - all, Math.min(y0, y1) - all, Math.max(x0, x1) + all, Math.max(y0, y1) + all, r < 0.2 ? ROD.dense * 1.5 : 1, (i, j) => {
    const q = long === 0 ? 0 : clamp(((i - x0) * (x1 - x0) + (j - y0) * (y1 - y0)) / long)
    const [a, b] = [i - x0 - (x1 - x0) * q, j - y0 - (y1 - y0) * q]
    const d = Math.hypot(a, b)
    return d > r + line ? null : d > r ? EDGE : a + b > r * 0.5 ? dark : c
  })
}

/* From his seat up: his coat, his arms to what he holds, and his head with the hair over the back of it. */
function paintSitter(p: NearScreen, { inks }: Looks, x: number, y: number, lean: number, side: 1 | -1): void {
  const { hip, neck, head, hair, arm } = SITTER
  limb(p, [x, y - hip.up, x + lean, y - neck.up], hip.r, inks.c)
  limb(p, [x + lean, y - head.up, x + lean, y - head.up + 0.3], head.r, inks.s)
  const [hx, hy] = [x + lean - side * hair.back, y - head.up - hair.up]
  limb(p, [hx, hy, hx + side * 0.8, hy - 0.2], hair.r, inks.h)
  limb(p, [x + lean + side * 0.4, y - neck.up + 0.4, x + side * arm.out, y - arm.up], arm.r, inks.c)
  limb(p, [x + side * arm.out, y - arm.up, x + side * (arm.out + 0.3), y - arm.up], arm.r * 0.9, inks.s)
}

/* A dugout from near, with the one who sits in it; (x, y) is her middle. One left on dry bed lies empty. */
export function paintFineBoat(p: NearScreen, k: Boat, x: number, y: number, beached: boolean): void {
  const { way, t, pace, looks } = k
  p.carry(x, y, () => {
    const [X, Y] = [Math.round(x), Math.round(y)]
    paintHull(p, k, X, Y)
    if (beached) {
      return
    }
    const lean = pace > RIDE.rows ? Math.sin(t * RIDE.beat) * Math.cos(way) * RIDE.lean : 0
    const seat = { x: X + Math.cos(way) * RIDE.seat, y: Y + Math.sin(way) * RIDE.seat * FORE }
    paintSitter(p, looks, seat.x, seat.y, lean, Math.cos(way) >= 0 ? 1 : -1)
    paintGear(p, k, seat.x, seat.y)
  })
}
