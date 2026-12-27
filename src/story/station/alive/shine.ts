import { hash, smooth, TAU, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { WARMTH } from '../look/yard/house.constants'
import type { Sail } from '../look/parts'
import { MAST } from '../plans/yard.constants'
import { BEACON, RUNWAY, SHEEN } from './alive.constants'

const STAR: RGB = [214, 230, 255]
const BULB: RGB = [255, 240, 204]

/* The light at the tip of the mast: it goes round as on a coast, near its turn toward us it is a star for a moment. */
export function paintBeacon(s: Screen, X: number, Y: number, g: number, t: number, c: RGB): void {
  const [x, y] = [X + MAST.x1 * g, Y + (MAST.y1 - 4) * g]
  const w = (t / BEACON.turnS) * TAU
  const reach = Math.min(BEACON.most, Math.max(BEACON.least, BEACON.far * g))
  for (const one of [0, Math.PI]) {
    const [i, j] = [Math.cos(w + one), Math.sin(w + one)]
    /* Seen a little from above: what comes toward us is short and bright. */
    const long = reach * Math.hypot(i, j * 0.3)
    const up = Math.atan2(j * 0.3 - 0.06, i)
    ray(s, x, y, up, long, c, BEACON.a * (0.55 + 0.45 * j))
    const flash = Math.max(0, j) ** 14
    s.glow(x, y, 3 + BEACON.flash * Math.sqrt(g) * flash, c, 0.35 + 0.5 * flash, 5)
  }
  s.ink(x, y, BULB)
  s.ink(x, y - 1, BULB, g < 0.2 ? 0 : 0.8)
}

function ray(s: Screen, x: number, y: number, w: number, long: number, c: RGB, a: number): void {
  if (long < 2 || a <= 0) {
    return
  }
  const [i, j] = [Math.cos(w), Math.sin(w)]
  for (let k = 1; k < long; k++) {
    const wide = 0.5 + k * BEACON.opens
    const thin = a * (1 - k / long) ** 1.4
    for (let e = -wide; e <= wide; e++) {
      const soft = thin * (1 - Math.abs(e) / (wide + 0.5))
      if (hash(Math.floor(x + i * k - j * e) * 7 + Math.floor(y + j * k + i * e) * 131, 4) < soft * 4 + 0.25) {
        s.add(x + i * k - j * e, y + j * k + i * e, c[0], c[1], c[2], soft)
      }
    }
  }
}

/* The lamps along the way in: a light runs along them, from her clamp to the mouth. */
export function paintRunway(s: Screen, X: number, Y: number, g: number, t: number): void {
  const { x0, x1, y, every, passS, wide } = RUNWAY
  const n = Math.floor((x1 - x0) / every)
  const front = ((t / passS) % 1) * (1 + 3 * wide)
  for (let k = 0; k <= n; k++) {
    const behind = front - k / n
    const lit = 0.22 + 0.78 * smooth(-wide * 0.5, 0, behind) * (1 - smooth(0, wide * 3, behind))
    const [i, j] = [Math.round(X + (x0 + k * every) * g), Math.round(Y + y * g)]
    s.glow(i, j, 2 + 9 * g * lit, WARMTH, 0.7 * lit, 4)
    s.ink(i, j, BULB, lit)
  }
}

/* The light of her star goes over a sail, from one corner to the other. */
export function paintSheen(s: Screen, q: Sail, X: number, Y: number, g: number, t: number, late: number): void {
  const p = (((t + late) % SHEEN.everyS) + SHEEN.everyS) % SHEEN.everyS / SHEEN.overS
  if (p > 1) {
    return
  }
  const middle = p * (q.wide + q.high * 0.5 + SHEEN.wide * 2) - SHEEN.wide
  const step = Math.min(3, 1 / g)
  for (let b = 1; b < q.high - 1; b += step) {
    const from = Math.max(1, middle - b * 0.5 - SHEEN.wide)
    const to = Math.min(q.wide - 1, middle - b * 0.5 + SHEEN.wide)
    for (let a = from; a < to; a += step) {
      const x = X + (q.x + a * q.a[0] + b * q.b[0]) * g
      const y = Y + (q.y + a * q.a[1] + b * q.b[1]) * g
      const near = 1 - Math.abs(a - middle + b * 0.5) / SHEEN.wide
      const cell = (Math.floor(a / 7) + Math.floor(b / 6)) % 2 === 0 ? 1 : 0.6
      s.add(x, y, STAR[0], STAR[1], STAR[2], SHEEN.a * near * cell)
    }
  }
}
