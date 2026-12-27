import { hash, mix, TAU, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { EDGE, FRAME, RAIL } from '../look/look.constants'
import type { Dyes } from '../look/yard/inks'
import type { Box } from '../plans/plan'
import { INNER, MOUTH } from '../plans/yardRooms.constants'
import type { Airlock } from './airlock'
import { DRAIN, GAUGE, JET, JETS, LEAF, LEFT, SIGNAL, WORKS } from './lock.constants'
import type { Loosened } from './loosened'

const MIST: RGB = [214, 226, 244]
const COLD: RGB = [255, 84, 62]
const MILD: RGB = [255, 190, 84]
const WARM: RGB = [150, 240, 160]
const WOOL: readonly RGB[] = [[196, 92, 70], [150, 66, 56]]
const STEEL: readonly RGB[] = [[196, 204, 220], [140, 150, 172]]

/* Red while there is no air, amber as it comes, green when all of it is there. */
const signalOf = (air: number): RGB => (air < 0.5 ? [255, mix(COLD[1], MILD[1], air * 2), mix(COLD[2], MILD[2], air * 2)] : [mix(MILD[0], WARM[0], air * 2 - 1), mix(MILD[1], WARM[1], air * 2 - 1), mix(MILD[2], WARM[2], air * 2 - 1)])

interface Leaves { box: Box; across: readonly [number, number]; open: number; dyes: Dyes; a: number }

/* Two leaves that part, one up and one down, into the wall they come out of. */
function leaves(s: Screen, X: number, Y: number, { box: { y0, y1 }, across: [x0, x1], open, dyes, a }: Leaves): void {
  const mid = Math.round((y0 + y1) / 2)
  const gone = Math.round(open * (mid - y0 + 1))
  for (let y = y0; y < y1; y++) {
    const upper = y < mid
    const at = upper ? y + gone : y - gone
    if (upper ? at >= mid : at < mid) {
      continue
    }
    const near = upper ? mid - 1 - at : at - mid
    for (let x = x0; x < x1; x++) {
      const c = near === 0 ? EDGE : near < 3 ? ((x + at) & 2) === 0 ? RAIL : FRAME[0] : near === 6 || near === 7 ? dyes.mid : x === x0 ? FRAME[3] : x === x1 - 1 ? FRAME[0] : FRAME[2]
      s.ink(X + x, Y + y, c, a)
    }
  }
}

/* The doors of the lock. X, Y is where the middle of the yard stands; `a`: how far the wall is open. */
export function paintDoors(s: Screen, X: number, Y: number, lock: Airlock, dyes: Dyes, a: number): void {
  leaves(s, X, Y, { box: MOUTH, across: LEAF.outer, open: lock.outer, dyes, a })
  leaves(s, X, Y, { box: INNER, across: LEAF.inner, open: lock.inner, dyes, a })
}

/* What tells of the air: a glass that fills, a lamp that changes its colour, and the breath that comes out of the walls, which calm eyes, with no `t`, are spared. */
export function paintAir(s: Screen, X: number, Y: number, { air, goal, sinceS }: Airlock, a: number, t: number | null): void {
  const c = signalOf(air)
  const [gx, gy] = [X + GAUGE.x, Y + GAUGE.y]
  for (let k = 0; k < 24; k++) {
    const w = (k / 24) * TAU - TAU / 4
    s.ink(gx + Math.cos(w) * GAUGE.r, gy + Math.sin(w) * GAUGE.r, k / 24 < air ? c : FRAME[0], a)
  }
  const hand = air * TAU * 0.98 - TAU / 4
  s.stroke(gx, gy, gx + Math.cos(hand) * 3, gy + Math.sin(hand) * 3, EDGE, a)
  s.disc(X + SIGNAL.x, Y + SIGNAL.y, 1.6, c, a)
  s.glow(X + SIGNAL.x, Y + SIGNAL.y, 22, c, 0.6 * a, 5)
  if (air === 0 || air === 1 || t === null) {
    return
  }
  /* In as it comes, and back into the walls and out by the mouth as it goes. */
  const strong = Math.min(1, sinceS * 4) * Math.min(1, (goal === 'in' ? 1 - air : air) * 5)
  for (let n = goal === 'in' ? 0 : -1; n < JETS.length; n++) {
    const jet = n < 0 ? DRAIN : JETS[n]
    const long = Math.hypot(jet.dx, jet.dy)
    const [ux, uy] = [jet.dx / long, jet.dy / long]
    for (let k = 0; k < JET.grains; k++) {
      const p = (t / JET.lastsS + hash(k, n + 5)) % 1
      const q = goal === 'in' ? p : 1 - p
      const out = q * JET.far * (0.55 + 0.45 * hash(k, n + 11))
      const off = (hash(k + Math.floor(t / JET.lastsS + hash(k, n + 5)) * 31, n) - 0.5) * 2 * JET.spread * out
      const [x, y] = [X + jet.x + ux * out - uy * off, Y + jet.y + uy * out + ux * off]
      const thin = JET.a * (1 - q) * strong * a
      s.ink(x, y, MIST, thin)
      s.ink(x + 1, y, MIST, thin * 0.7)
      s.ink(x, y + 1, MIST, thin * 0.6)
    }
  }
}

/* The door he is going to: light grows along it from both its ends, amber until it lets one through, and marks run toward it. As he turns round the one goes out while the other comes. */
export function paintWorks(s: Screen, X: number, Y: number, lock: Airlock, a: number, t: number | null): void {
  for (const [out, share] of [[true, 1 - lock.heads], [false, lock.heads]] as const) {
    if (share > 0) {
      paintNext(s, X, Y, lock, { out, a: a * share, t })
    }
  }
}

function paintNext(s: Screen, X: number, Y: number, { air, outer, inner }: Airlock, { out, a, t }: { out: boolean; a: number; t: number | null }): void {
  const { x, y0, y1 } = out ? WORKS.outer : WORKS.inner
  const done = out ? 1 - air : air
  const open = out ? outer : inner
  const c = done === 1 ? WARM : MILD
  const half = ((y1 - y0) / 2) * done
  for (let y = y0; y < y1; y++) {
    const lit = Math.min(y - y0, y1 - 1 - y) <= half
    s.ink(X + x, Y + y, lit ? c : FRAME[0], a)
    s.ink(X + x + (out ? 1 : -1), Y + y, lit ? c : FRAME[0], 0.5 * a)
  }
  const beats = t === null ? 0.8 : 0.7 + 0.3 * Math.sin(t * WORKS.runs)
  s.glow(X + x, Y + (y0 + y1) / 2, WORKS.r, c, (done === 1 ? 0.3 + 0.4 * open : 0.55 * beats) * a, 5)
  const way = out ? -1 : 1
  for (let k = 0; k < WORKS.marks; k++) {
    const lit = t === null ? 0.7 : 0.25 + 0.75 * Math.max(0, Math.sin(t * WORKS.runs - k * 1.2))
    for (let e = -3; e <= 3; e++) {
      s.ink(X + x - way * (4 + (WORKS.marks - k) * WORKS.apart + Math.abs(e)), Y + (y0 + y1) / 2 + e, c, lit * a)
    }
  }
}

/* A glove, a wrench and a cup, as they turn. */
export function paintLeft(s: Screen, X: number, Y: number, left: Loosened, a: number): void {
  left.all.forEach(({ y, turn }, k) => {
    const { is, x } = LEFT[k]
    const [i, j] = [X + x, Y + y]
    const [c, n] = [Math.cos(turn), Math.sin(turn)]
    const dot = (u: number, v: number, ink: RGB): void => s.ink(i + u * c - v * n, j + u * n + v * c, ink, a)
    for (let u = -3; u <= 3; u += 0.5) {
      if (is === 'wrench') {
        dot(u * 1.2, 0, STEEL[u < 2 ? 1 : 0])
        if (Math.abs(u) > 2) {
          dot(u * 1.2, -1.4, STEEL[0])
          dot(u * 1.2, 1.4, STEEL[1])
        }
      } else {
        for (let v = -2; v <= 2; v += 0.5) {
          const inks = is === 'glove' ? WOOL : STEEL
          if (is === 'glove' ? Math.abs(u) < 2.5 || (v > 0 && Math.abs(v) !== 1) : Math.abs(u) < 2) {
            dot(u, v, inks[v > 0 ? 1 : 0])
          }
        }
      }
    }
  })
}
