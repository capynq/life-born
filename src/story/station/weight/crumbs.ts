import { clamp, hash, hex, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Beam, Lamp } from '../look/lights'
import type { Box } from '../plans/plan'
import type { Solid } from '../walk/solid'
import { DUST } from './seen.constants'
import type { Weight } from './weight.constants'

/* Small stuff that lies about where a drive starves: how many, how fast all of it leaps up as the weight goes, how soon it hangs, how it falls when that comes again, and how it springs from the floor. Cells and seconds. `rests`: how much one sees of it without his lamp. */
export const CRUMBS = { many: 72, up: 15, upMore: 34, hangs: 0.9, drifts: 1.6, pull: 74, most: 96, back: 0.32, rests: 0.45, lit: 0.9, big: 0.55, high: 0.2 } as const
const COLOURS: readonly RGB[] = [hex('#d8c398'), hex('#9a8a74'), hex('#a9b9d2'), hex('#c98f5c')]

interface Crumb { x: number; y: number; vy: number; floor: number; top: number; own: number; c: RGB; w: number; h: number }

/* As the weight of a room goes they all rise and hang, and as it comes they rain down: by them one sees what it weighs. */
export class Crumbs {
  readonly all: Crumb[]
  /* So far has the finer dust sunk by now. */
  sunk = 0
  private was: Weight
  private sinceS = 9

  constructor(readonly box: Box, on: Solid, now: Weight) {
    this.was = now
    this.all = Array.from({ length: CRUMBS.many }, (_, k) => crumb(box, on, k)).filter((k) => k !== null)
    for (const k of now === 'none' ? this.all : []) {
      k.y = k.top + (k.floor - k.top) * hash(k.own * 1e4, 32)
    }
  }

  step(dt: number, now: Weight): void {
    const goes = now === 'none' && this.was !== 'none'
    this.sinceS = now === this.was ? this.sinceS + dt : 0
    this.was = now
    this.sunk += now === 'none' ? 0 : dt * (DUST.sinks + DUST.rains * Math.exp(-this.sinceS))
    for (const k of this.all) {
      if (goes) {
        k.vy = -CRUMBS.up - CRUMBS.upMore * k.own
      }
      if (now === 'none') {
        hangs(k, dt)
      } else {
        falls(k, dt)
      }
    }
  }

  paint(s: Screen, X: number, Y: number, { lamp, share, open }: { lamp: Lamp; share: Beam['share'] | null; open: number }): void {
    for (const { x, y, c, w, h } of this.all) {
      const [dx, dy] = [Math.floor(x) - lamp.x, Math.floor(y) - lamp.y]
      const d = Math.hypot(dx, dy)
      const lit = share !== null && d < lamp.r ? share(dx, dy, d) * (1 - d / lamp.r) : 0
      const a = open * Math.min(1, CRUMBS.rests + CRUMBS.lit * lit)
      for (let n = 0; n < w * h; n++) {
        s.ink(Math.floor(X + x) + (n % w), Math.floor(Y + y) - Math.floor(n / w), c, n === 0 ? a : a * 0.75)
      }
    }
  }
}

function crumb({ x0, y0, x1, y1 }: Box, on: Solid, n: number): Crumb | null {
  const x = Math.round(x0 + 4 + hash(n, 31) * (x1 - x0 - 8))
  let floor = Math.round((y0 + y1) / 2)
  let top = floor
  if (on.hard(x, floor)) {
    return null
  }
  while (floor < y1 && !on.hard(x, floor + 1)) {
    floor++
  }
  while (top > y0 && !on.hard(x, top - 1)) {
    top--
  }
  const own = hash(n, 34)
  return { x, y: floor, vy: 0, floor, top, own, c: COLOURS[n % COLOURS.length], w: hash(n, 35) < CRUMBS.big ? 2 : 1, h: hash(n, 35) < CRUMBS.high ? 2 : 1 }
}

/* Up, ever slower, till it only drifts. Each keeps to its own column, so none has to look for walls. */
function hangs(k: Crumb, dt: number): void {
  const f = 1 - Math.exp(-dt / CRUMBS.hangs)
  k.vy += ((k.own - 0.5) * 2 * CRUMBS.drifts - k.vy) * f
  k.y = clamp(k.y + k.vy * dt, k.top + 1, k.floor)
}

function falls(k: Crumb, dt: number): void {
  if (k.y >= k.floor && k.vy === 0) {
    return
  }
  k.vy = Math.min(CRUMBS.most * (0.75 + 0.25 * k.own), k.vy + CRUMBS.pull * dt)
  k.y += k.vy * dt
  if (k.y >= k.floor) {
    k.y = k.floor
    k.vy = k.vy > 12 ? -k.vy * CRUMBS.back : 0
  }
}
