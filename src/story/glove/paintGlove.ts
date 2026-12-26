import { hash, TAU } from '../base/math'
import type { Screen } from '../base/screen'
import { seenAt, type Bench } from '../hands/bench'
import type { Pilot } from '../land/pilot/pilot'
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
function fist(p: Screen, x: number, y: number, lit: number): void {
  for (let j = -2; j <= 2; j++) {
    for (let i = -2; i <= 2; i++) {
      const out = Math.max(Math.abs(i), Math.abs(j))
      if (Math.abs(i) + Math.abs(j) < 4) {
        p.ink(x + i, y + j, out === 2 ? DARK : j < 0 ? COPPER.c : i > 0 ? COPPER.b : COPPER.a, out === 2 ? 0.55 : 1)
      }
    }
  }
  p.ink(x, y, lit > 0.4 ? WHITE : LIGHT)
}

/* Seen on his hand always; while light gathers in it his arm is stretched out to what he will push, and dust is drawn in. */
export function paintGlove(p: Screen, palm: Palm, { here, pilot }: Bench): void {
  if (!palm.worn || pilot.climb > 0 && !pilot.aloft || pilot.laden) {
    return
  }
  const { share, recoil, t } = palm
  const feet = here.flat(seenAt(here, pilot)) - pilot.climb
  const x = here.x(pilot.col)
  if (share <= 0 && recoil <= 0) {
    const { x: dx, y: dy } = hanging(pilot)
    fist(p, Math.round(x) + dx, Math.round(feet) - dy, 0)
    return
  }
  const far = share > 0 ? HAND.out - share * 3 : HAND.out + recoil * 3
  const sx = Math.round(x) + Math.sign(Math.round(palm.dir.x * 2)) * 3
  const sy = Math.round(feet) - HAND.breast
  const hx = Math.round(x + palm.dir.x * far)
  const hy = Math.round(sy + palm.dir.y * far * 0.6)
  for (const off of [0, 1]) {
    p.stroke(sx, sy + off, hx, hy + off, off === 0 ? [255, 250, 240] : [179, 185, 210])
  }
  fist(p, hx, hy, Math.max(share, recoil))
  if (share > 0) {
    p.glow(hx, hy, 8 + share * 20, LIGHT, 0.35 + share * 0.6, 6)
    p.disc(hx, hy, share * 2.4, WHITE, 0.9)
    for (let k = 0; k < DUST; k++) {
      const f = (t * 3.4 + hash(k, 21)) % 1
      const a = hash(k, 22) * TAU + f * 1.6
      const r = (1 - f) * (13 + share * 9)
      p.add(hx + Math.cos(a) * r, hy + Math.sin(a) * r * 0.8, LIGHT[0], LIGHT[1], LIGHT[2], f * (0.4 + share * 0.6))
      p.add(hx + Math.cos(a - 0.14) * (r + 2), hy + Math.sin(a - 0.14) * (r + 2) * 0.8, LIGHT[0], LIGHT[1], LIGHT[2], f * 0.4 * share)
    }
  } else {
    p.glow(hx, hy, 24 * recoil, WHITE, recoil * 0.85, 5)
  }
}
