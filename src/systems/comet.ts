import { AU_PER_X, WORLD_PER_X } from './constants'
import { drawnOrbitRadius } from './drawn'
import { displayRadius } from './display'
import { orbitOffsetInto } from './kepler'
import { YEARS_PER_GAME_SECOND } from './star'
import type { Offset } from './types'

/* LB-129's impactor on rails: a parabola about the star through the target's position at the hit, run backward in time by Barker's equation. Years and AU, mu = 4 pi^2 M for M in suns, so a hit at 1 AU arrives at 8.9 AU/yr. The target stands still over a fall (a planet's period is 60 game-s and up, a fall is decades), so the end is the target's physical offset at the hit's epoch time and the path is built backward from it. The hit is inbound: before the hit the distance only falls, perihelion lies past it. */
const TWO_PI = 2 * Math.PI
const MU_PER_SUN = TWO_PI * TWO_PI
const Q_MIN = 0.05
const Q_MAX = 0.9
const HALF = 0.5

export interface CometTarget {
  x: number
  e: number
  omega: number
  m0: number
  period: number
}

/* A path fixed by its target and its hit: the perihelion distance and sweep (from the row's approach unit), the perihelion's direction, the hit's place on the parabola and the epoch time of the hit. Built once per row and reused every frame. */
export interface CometAim {
  q: number
  sweep: number
  phiPeri: number
  dEnd: number
  wEnd: number
  scaleYears: number
  hitEpoch: number
  rEndAU: number
}

/* The comet at one moment: its physical offset from the star in x units (the planets' offset before the radial compression), its distance in AU, the unit vector away from the star (the tail's direction) and the years left to the hit. */
export interface CometState {
  dx: number
  dy: number
  rAU: number
  tx: number
  ty: number
  yearsToHit: number
}

export function emptyAim(): CometAim {
  return { q: 0, sweep: 1, phiPeri: 0, dEnd: 0, wEnd: 0, scaleYears: 1, hitEpoch: 0, rEndAU: 0 }
}

export function emptyCometState(): CometState {
  return { dx: 0, dy: 0, rAU: 0, tx: 1, ty: 0, yearsToHit: 0 }
}

const end: Offset = { dx: 0, dy: 0 }
const at = emptyCometState()
const drawnAt: Offset = { dx: 0, dy: 0 }

/* The aim of an impactor at `target`: the end is the target's offset at `hitEpoch` (game-s on the clock the planets use, the epoch time of the state the hit leaves). `approach` in [0, 1): its low half sweeps prograde and its high half retrograde, and the rest of the unit (twice it, fractional) places the perihelion between 0.05 and 0.9 of the target's distance from the star at the hit. `starSuns` is the star's mass in suns (the host's mass over GAME_MASS_PER_SUN); 1 when unknown. */
export function aimCometInto(aim: CometAim, target: CometTarget, hitEpoch: number, approach: number, starSuns = 1): CometAim {
  orbitOffsetInto(end, target.x, target.e, target.omega, target.m0, target.period, hitEpoch)
  const rEnd = (Math.hypot(end.dx, end.dy) / WORLD_PER_X) * AU_PER_X
  const doubled = approach * 2
  const v = doubled - Math.floor(doubled)
  aim.sweep = approach < HALF ? 1 : -1
  aim.q = rEnd * (Q_MIN + (Q_MAX - Q_MIN) * v)
  aim.rEndAU = rEnd
  aim.dEnd = aim.q > 0 ? -Math.sqrt(Math.max(0, rEnd / aim.q - 1)) : 0
  aim.wEnd = aim.dEnd + (aim.dEnd * aim.dEnd * aim.dEnd) / 3
  aim.phiPeri = Math.atan2(end.dy, end.dx) - aim.sweep * 2 * Math.atan(aim.dEnd)
  aim.scaleYears = Math.sqrt((2 * aim.q * aim.q * aim.q) / (MU_PER_SUN * Math.max(starSuns, 1e-6)))
  aim.hitEpoch = hitEpoch
  return aim
}

/* The root D of D + D^3 / 3 = w by Cardano: D = z - 1 / z with z^3 = 1.5 w + sqrt(1 + 2.25 w^2), taken on |w| so a large negative w does not cancel. */
export function barkerD(w: number): number {
  const a = 1.5 * Math.abs(w)
  const z = Math.cbrt(a + Math.sqrt(a * a + 1))
  const d = z - 1 / z
  return w < 0 ? -d : d
}

/* The years before the hit at game time `t` on the planets' clock. */
export function yearsBeforeHit(aim: CometAim, t: number): number {
  return (aim.hitEpoch - t) * YEARS_PER_GAME_SECOND
}

/* The comet `years` before the hit (negative: after it, past the target, along the same parabola). No allocation. */
export function cometAtInto(out: CometState, aim: CometAim, years: number): CometState {
  const d = barkerD(aim.wEnd - years / aim.scaleYears)
  const r = aim.q * (1 + d * d)
  const phi = aim.phiPeri + aim.sweep * 2 * Math.atan(d)
  const c = Math.cos(phi)
  const s = Math.sin(phi)
  out.rAU = r
  out.tx = c
  out.ty = s
  out.dx = (r * c * WORLD_PER_X) / AU_PER_X
  out.dy = (r * s * WORLD_PER_X) / AU_PER_X
  out.yearsToHit = years
  return out
}

export function cometAtTimeInto(out: CometState, aim: CometAim, t: number): CometState {
  return cometAtInto(out, aim, yearsBeforeHit(aim, t))
}

/* The page's drawn offset: the physical offset through drawnOffsetInto's own radial rescale, so at the hit it is the planet's drawn position. */
export function cometDrawnOffsetInto(out: Offset, aim: CometAim, years: number): Offset {
  cometAtInto(at, aim, years)
  const len = Math.hypot(at.dx, at.dy)
  const k = len === 0 ? 0 : drawnOrbitRadius(len / WORLD_PER_X) / len
  out.dx = at.dx * k
  out.dy = at.dy * k
  return out
}

/* The sim's display offset (displayOffsetInto's rescale), for sim-side tests. */
export function cometDisplayOffsetInto(out: Offset, aim: CometAim, years: number): Offset {
  cometAtInto(at, aim, years)
  const len = Math.hypot(at.dx, at.dy)
  const k = len === 0 ? 0 : displayRadius(len / WORLD_PER_X) / len
  out.dx = at.dx * k
  out.dy = at.dy * k
  return out
}

/* `n` drawn points (x, y pairs, n >= 2) of the path at equal steps of time from `fromYears` before the hit to `toYears`, for a dotted line. The comet is fastest near the star, so the dots spread out there. */
export function cometPathPointsInto(out: Float64Array, n: number, aim: CometAim, fromYears: number, toYears = 0): Float64Array {
  for (let i = 0; i < n; i++) {
    const years = n < 2 ? toYears : fromYears + ((toYears - fromYears) * i) / (n - 1)
    cometDrawnOffsetInto(drawnAt, aim, years)
    out[2 * i] = drawnAt.dx
    out[2 * i + 1] = drawnAt.dy
  }
  return out
}
