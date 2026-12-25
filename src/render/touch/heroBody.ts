import { BODY, HAND, type ClothName } from './hero.constants'

/* How he floats, all in his own height. */
export interface Limbs {
  /* Where he stretches his hand, from the middle of him; `out` 0 to 1: how far he does. */
  toX: number
  toY: number
  out: number
  /* Seconds, for the slow swing of his legs. */
  time: number
  /* 0 to 1: his limbs flung wide. */
  wide: number
}

type Place = readonly [number, number, number]

/* A round limb from `a` to `b`. */
export interface Limb {
  a: Place
  b: Place
  ra: number
  rb: number
  cloth: ClothName
  part: 'helmet' | 'arm' | 'leg' | 'chest' | 'pack' | 'plain'
}

const mix = (a: number, b: number, t: number): number => a + (b - a) * t

/* The elbow of an arm from `s` to `h`, bent downward. */
function elbow(s: Place, h: Place, upper: number, lower: number): Place {
  const dx = h[0] - s[0]
  const dy = h[1] - s[1]
  const d = Math.max(0.02, Math.min(upper + lower - 1e-4, Math.hypot(dx, dy)))
  const along = (d * d + upper * upper - lower * lower) / (2 * d)
  const off = Math.sqrt(Math.max(0, upper * upper - along * along))
  const ux = dx / d
  const uy = dy / d
  const low = ux > 0 ? 1 : -1
  return [s[0] + ux * along - uy * off * low, s[1] + uy * along + ux * off * low, (s[2] + h[2]) / 2 + 0.02]
}

function leg(into: Limb[], from: Place, a: number, bend: number): void {
  const { upper, lower } = BODY.leg
  const knee: Place = [from[0] - Math.sin(a) * upper, from[1] + Math.cos(a) * upper, from[2]]
  const b = a - bend
  const ankle: Place = [knee[0] - Math.sin(b) * lower, knee[1] + Math.cos(b) * lower, from[2]]
  const toe: Place = [ankle[0] - Math.cos(b) * 0.065, ankle[1] - Math.sin(b) * 0.065 + 0.012, from[2]]
  into.push(
    { a: from, b: knee, ra: 0.078, rb: 0.064, cloth: 'suit', part: 'plain' },
    { a: knee, b: ankle, ra: 0.064, rb: 0.056, cloth: 'suit', part: 'leg' },
    { a: ankle, b: toe, ra: 0.054, rb: 0.044, cloth: 'joint', part: 'plain' },
  )
}

/* All of him, and where his fingertip is. */
export function heroBody(p: Limbs): { limbs: Limb[]; tip: Place } {
  const { helmet, chest, hips, pack, shoulder, hip, arm } = BODY
  const slow = Math.sin(p.time * 0.7)
  const other = Math.sin(p.time * 0.53 + 1.7)
  const limbs: Limb[] = []
  const [sx, sy, sz] = shoulder.at
  const dx = p.toX - sx
  const dy = p.toY - sy
  const far = Math.max(0.001, Math.hypot(dx, dy))
  const most = Math.min(far, HAND.most)
  const hx = mix(HAND.rest[0], (dx / far) * most, p.out)
  const hy = mix(HAND.rest[1] + 0.02 * slow, (dy / far) * most, p.out) - p.wide * 0.3
  const long = Math.max(0.001, Math.hypot(hx, hy))
  const palm = Math.min(long, arm.upper + arm.lower) / long
  const hand: Place = [sx + hx * palm, sy + hy * palm, sz * mix(1, 0.4, p.out)]
  const tip: Place = [sx + hx, sy + hy, hand[2]]
  const bend = elbow(shoulder.at, hand, arm.upper, arm.lower)
  const [fx, fy, fz] = shoulder.far
  const away: Place = [fx + HAND.far[0] - p.out * 0.06, fy + HAND.far[1] + 0.03 * other - p.wide * 0.28, fz]
  leg(limbs, hip.far, mix(-0.05 + 0.1 * other, -0.7, p.wide), mix(0.65 + 0.12 * slow, 0.2, p.wide))
  limbs.push(
    { a: shoulder.far, b: elbow(shoulder.far, away, arm.upper, arm.lower), ra: 0.052, rb: 0.046, cloth: 'suit', part: 'plain' },
    { a: elbow(shoulder.far, away, arm.upper, arm.lower), b: away, ra: 0.046, rb: 0.044, cloth: 'suit', part: 'arm' },
    { a: away, b: away, ra: 0.05, rb: 0.05, cloth: 'joint', part: 'plain' },
    { a: pack.top, b: pack.low, ra: pack.r, rb: pack.r, cloth: 'pack', part: 'pack' },
    { a: chest.at, b: hips.at, ra: chest.r, rb: hips.r, cloth: 'suit', part: 'chest' },
    { a: [-0.045, -0.232, 0.01], b: [0.04, -0.232, 0.01], ra: 0.075, rb: 0.075, cloth: 'band', part: 'plain' },
    { a: helmet.at, b: helmet.at, ra: helmet.r, rb: helmet.r, cloth: 'suit', part: 'helmet' },
  )
  leg(limbs, hip.at, mix(0.42 + 0.1 * slow, 0.8, p.wide), mix(0.95 + 0.14 * other, 0.3, p.wide))
  limbs.push(
    { a: shoulder.at, b: bend, ra: shoulder.r, rb: 0.049, cloth: 'suit', part: 'plain' },
    { a: bend, b: hand, ra: 0.049, rb: 0.044, cloth: 'suit', part: 'arm' },
    { a: hand, b: hand, ra: 0.05, rb: 0.05, cloth: 'joint', part: 'plain' },
  )
  if (p.out > 0.25) {
    limbs.push({ a: hand, b: tip, ra: 0.026, rb: 0.019, cloth: 'joint', part: 'plain' })
  }
  return { limbs, tip }
}
