import { hash, TAU } from '../base/math'
import type { Screen } from '../base/screen'
import { seenAt, type Bench } from '../hands/bench'
import type { Pilot } from '../land/pilot/pilot'
import { taken } from '../land/near/figure/fineHero'
import { NearScreen } from '../land/near/nearScreen'
import { spark } from '../land/near/rings'
import { COPPER, DARK, HAND, LIGHT, WHITE } from './glove.constants'
import type { Palm } from './palm'

/* Where the glove hangs beside him, by the way he looks. */
const HANGS = { front: { x: -5, y: 6 }, back: { x: 5, y: 6 }, side: { x: 1, y: 6 } } as const

const DUST = 9

function hanging(q: Pilot): { x: number; y: number } {
  const at = HANGS[q.face]
  return { x: q.face === 'side' && q.left ? -at.x - 1 : at.x, y: at.y }
}

/* A fist of copper with a lamp in it, three cells wide. */
function fist(p: Screen, x: number, y: number, lit: number, a: number): void {
  for (let j = -2; j <= 2; j++) {
    for (let i = -2; i <= 2; i++) {
      const out = Math.max(Math.abs(i), Math.abs(j))
      if (Math.abs(i) + Math.abs(j) < 4) {
        p.ink(x + i, y + j, out === 2 ? DARK : j < 0 ? COPPER.c : i > 0 ? COPPER.b : COPPER.a, (out === 2 ? 0.55 : 1) * a)
      }
    }
  }
  p.ink(x, y, lit > 0.4 ? WHITE : LIGHT, a)
}

/* His palm while he pushes, in cells from between his boots; null while his arm hangs. */
export function palmOf({ share, recoil, dir }: Pick<Palm, 'share' | 'recoil' | 'dir'>): { x: number; up: number } | null {
  if (share <= 0 && recoil <= 0) {
    return null
  }
  const far = share > 0 ? HAND.out - share * 3 : HAND.out + recoil * 3
  return { x: dir.x * far, up: HAND.breast - dir.y * far * 0.6 }
}

/* Seen on his hand always; while light gathers in it his arm is stretched out to what he will push, and dust is drawn in. */
export function paintGlove(p: Screen, palm: Palm, { here, pilot }: Bench): void {
  if (!palm.worn || pilot.climb > 0 && !pilot.aloft || pilot.laden) {
    return
  }
  const { share, recoil, t } = palm
  const feet = here.flat(seenAt(here, pilot)) - pilot.climb
  const x = here.x(pilot.col)
  const at = palmOf(palm)
  /* From near it is drawn as a part of him. */
  const small = p instanceof NearScreen && p.fine > 1 ? 1 - taken(p.close) : 1
  if (at === null) {
    const { x: dx, y: dy } = hanging(pilot)
    if (small > 0) {
      fist(p, Math.round(x) + dx, Math.round(feet) - dy, 0, small)
    }
    return
  }
  const sx = Math.round(x) + Math.sign(Math.round(palm.dir.x * 2)) * 3
  const sy = Math.round(feet) - HAND.breast
  const hx = Math.round(x + at.x)
  const hy = Math.round(feet - at.up)
  if (small > 0) {
    for (const off of [0, 1]) {
      p.stroke(sx, sy + off, hx, hy + off, off === 0 ? [255, 250, 240] : [179, 185, 210], small)
    }
    fist(p, hx, hy, Math.max(share, recoil), small)
  }
  if (share > 0) {
    p.glow(hx, hy, 8 + share * 20, LIGHT, 0.35 + share * 0.6, 6)
    p.disc(hx, hy, share * 2.4, WHITE, 0.9)
    for (let k = 0; k < DUST; k++) {
      const f = (t * 3.4 + hash(k, 21)) % 1
      const a = hash(k, 22) * TAU + f * 1.6
      const r = (1 - f) * (13 + share * 9)
      spark(p, hx + Math.cos(a) * r, hy + Math.sin(a) * r * 0.8, LIGHT, f * (0.4 + share * 0.6))
      spark(p, hx + Math.cos(a - 0.14) * (r + 2), hy + Math.sin(a - 0.14) * (r + 2) * 0.8, LIGHT, f * 0.4 * share)
    }
  } else {
    p.glow(hx, hy, 24 * recoil, WHITE, recoil * 0.85, 5)
  }
}
