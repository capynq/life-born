import { clamp, mix, smooth } from '../../base/math'
import type { Spot } from '../plans/plan'
import { GROUND, PADS, PASSERS, SPAN, TRIP } from './alive.constants'
import { CRAFTS } from './crafts.constants'
import type { Flown } from './craft'

type Pad = (typeof PADS)[number]
type Passer = (typeof PASSERS)[number]

const AWAY: Spot = { x: -1500, y: -500 }
const past = (t: number, everyS: number): number => ((t % everyS) + everyS) % everyS

/* The place on the world below the small ones come from: as large as the yard is seen, it lies elsewhere. */
export function groundAt(g: number, out: Spot): Spot {
  const k = clamp(Math.log(Math.min(1, g) * 3) / Math.log(GROUND.g * 3))
  out.x = mix(GROUND.near.x, GROUND.far.x, k)
  out.y = mix(GROUND.near.y, GROUND.far.y, k)
  return out
}

const at: Spot = { x: 0, y: 0 }
const curve = (a: number, b: number, c: number, q: number): number => (1 - q) * (1 - q) * a + 2 * q * (1 - q) * b + q * q * c

/* Where the craft of a pad is at a moment: it comes, slows, rises to its pad, stays there and goes again. False while none is about. */
export function visits(pad: Pad, t: number, g: number, out: Flown): boolean {
  const s = past(t + pad.at, pad.everyS)
  const { waysS, staysS, low } = TRIP
  if (s > waysS * 2 + staysS) {
    return false
  }
  const home = pad.from === 'world' ? groundAt(g, at) : AWAY
  const comes = s < waysS
  const goes = s > waysS + staysS
  const p = comes ? s / waysS : goes ? 1 - (s - waysS - staysS) / waysS : 1
  /* Quick while it is far off, and at its pad as slow as a hand that lays something down. */
  const q = 1 - (1 - p) ** 2.4
  const half = CRAFTS[pad.hull].length / 2
  const y = pad.y + half + 1
  out.x = curve(home.x, pad.x, pad.x, q)
  out.y = curve(home.y, y + low, y, q)
  out.k = mix(0.16, 1, smooth(0, 0.8, q))
  out.a = smooth(0, 0.1, p)
  out.left = home.x > pad.x === comes || (p === 1 && home.x > pad.x)
  out.burns = p === 1 ? 0 : goes ? smooth(1, 0.86, p) * 0.9 : 0.75 * (1 - smooth(0.3, 0.6, p))
  out.lifts = p === 1 ? 0 : smooth(0.4, 0.62, p) * (goes ? 1 : 1 - smooth(0.96, 1, p))
  return true
}

/* One that only goes by. */
export function passes(one: Passer, t: number, out: Flown): boolean {
  const s = past(t + one.at, one.everyS)
  if (s > one.overS) {
    return false
  }
  const p = s / one.overS
  const [a, b] = one.left ? [SPAN.x1, SPAN.x0] : [SPAN.x0, SPAN.x1]
  out.x = mix(a, b, p)
  out.y = mix(one.y0, one.y1, p) + Math.sin(p * Math.PI) * 40
  out.k = one.k
  out.a = smooth(0, SPAN.fades, p) * (1 - smooth(1 - SPAN.fades, 1, p)) * 0.8
  out.left = one.left
  out.burns = 0.7
  out.lifts = 0
  return true
}
