import { blended, hash, packed, smooth, TAU } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Here } from '../../land/here'
import { BURST, SMOKE_INK, TRAIL } from '../danger.constants'
import type { Rock } from '../rock'

interface Ball {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  age: number
  n: number
}

const INKS = SMOKE_INK.map((c) => packed(...(c as [number, number, number])))
/* What thins a ball of smoke, its own and not the picture's: soft lumps a few cells wide with a fine grain on them, so that it wears into rags. */
const RAGS = 64
const rags = new Float32Array(RAGS * RAGS)
for (let o = 0; o < rags.length; o++) {
  let v = 0
  for (const [wide, share] of [[8, 0.65], [4, 0.35]]) {
    const i = (o % RAGS) / wide
    const j = Math.floor(o / RAGS) / wide
    const n = RAGS / wide
    const at = (a: number, b: number): number => hash((a % n) + (b % n) * n, 371 + wide)
    const [i0, j0] = [Math.floor(i), Math.floor(j)]
    const [u, w] = [smooth(0, 1, i - i0), smooth(0, 1, j - j0)]
    v += share * ((at(i0, j0) * (1 - u) + at(i0 + 1, j0) * u) * (1 - w) + (at(i0, j0 + 1) * (1 - u) + at(i0 + 1, j0 + 1) * u) * w)
  }
  rags[o] = Math.min(0.999, Math.max(0.02, (v - 0.5) * 1.3 + 0.5)) * TRAIL.lumps + hash(o, 372) * (1 - TRAIL.lumps)
}

const AIR = { rises: 5, drifts: 4, slows: 1.8 } as const

/* The smoke of a rock, ball by ball where it was, in the ground's picture. It hangs in the sky long after. */
export class Trail {
  private balls: Ball[] = []
  private last: { x: number; y: number } | null = null
  private n = 0

  clear(): void {
    this.balls = []
    this.last = null
  }

  /* It came from far: its smoke is there already. */
  begin({ first, v, r }: Rock): void {
    this.clear()
    const d = Math.hypot(v.x, v.y) || 1
    for (let q = TRAIL.back; q > 0; q -= TRAIL.gap) {
      this.add(first.x - (v.x / d) * q, first.y - (v.y / d) * q, r, (q / TRAIL.back) * TRAIL.s * 0.7)
    }
    this.last = { ...first }
  }

  private add(x: number, y: number, r: number, age = 0): void {
    const n = this.n++
    this.balls.push({ x: x + (hash(n, 361) - 0.5) * r * 0.8, y: y + (hash(n, 362) - 0.5) * r * 0.8, vx: (hash(n, 363) - 0.3) * AIR.drifts, vy: -AIR.rises * hash(n, 364), r: r * TRAIL.size * (0.6 + 0.75 * hash(n, 365)), age, n })
    if (this.balls.length > TRAIL.most) {
      this.balls.shift()
    }
  }

  /* Where it strikes: fire that flies apart, rises and is smoke. */
  burst(x: number, y: number): void {
    for (let k = 0; k < BURST.balls; k++) {
      const n = this.n
      const a = (k / BURST.balls) * TAU + hash(n, 366)
      const v = BURST.v * (0.3 + 0.7 * hash(n, 367))
      this.add(x + Math.cos(a) * 6, y + Math.sin(a) * 4, BURST.r / TRAIL.size, -0.25 * hash(n, 368))
      Object.assign(this.balls[this.balls.length - 1], { vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6 - BURST.up * hash(n, 369) })
    }
  }

  step(dt: number, rock: Rock | null): void {
    const e = Math.exp(-dt * AIR.slows)
    for (const k of this.balls) {
      k.age += dt
      k.x += k.vx * dt
      k.y += k.vy * dt
      k.vx = (k.vx - AIR.drifts * 0.4) * e + AIR.drifts * 0.4
      k.vy = (k.vy + AIR.rises * 0.6) * e - AIR.rises * 0.6
    }
    this.balls = this.balls.filter((k) => k.age < TRAIL.s)
    if (rock === null) {
      this.last = null
      return
    }
    const { seen, r } = rock
    const from = this.last ?? seen
    const d = Math.hypot(seen.x - from.x, seen.y - from.y)
    const n = Math.floor(d / TRAIL.gap)
    for (let k = 1; k <= n; k++) {
      const f = (k * TRAIL.gap) / d
      this.add(from.x + (seen.x - from.x) * f, from.y + (seen.y - from.y) * f, r)
    }
    if (n > 0 || this.last === null) {
      this.last = seen
    }
  }

  /* A blast of air drives it apart. */
  blow(x: number, y: number, ux: number, uy: number, reach: number, v: number): void {
    for (const k of this.balls) {
      const d = Math.hypot(k.x - x, k.y - y)
      if (d < reach) {
        const f = (1 - d / reach) * v
        k.vx += f * (ux * 0.7 + ((k.x - x) / (d || 1)) * 0.6)
        k.vy += f * (uy * 0.7 + ((k.y - y) / (d || 1)) * 0.6)
      }
    }
  }

  paint(p: Screen, here: Here): void {
    const dx = here.x(0)
    const dy = here.flat(0)
    for (const k of this.balls) {
      paintBall(p, k, Math.round(k.x + dx), Math.round(k.y + dy), false)
    }
    for (const k of this.balls) {
      paintBall(p, k, Math.round(k.x + dx), Math.round(k.y + dy), true)
    }
  }
}

/* Hot at first, then dark, then thin and grey; all the balls first, and then the lit crown of some of them, so that they are one cloud. */
function paintBall(p: Screen, { age, r, n }: Ball, cx: number, cy: number, crown: boolean): void {
  if (crown && (n % 5 > 2 || age > TRAIL.s * 0.7)) {
    return
  }
  const f = Math.max(0, age / TRAIL.s)
  const whole = Math.min(TRAIL.wide, r + TRAIL.grows * Math.max(0, age))
  const wide = crown ? whole * 0.62 : whole
  const x = cx - (crown ? Math.round(whole * 0.2) : 0)
  const y = cy - (crown ? Math.round(whole * 0.35) : 0)
  if (x < -wide || y < -wide || x > p.w + wide || y > p.h + wide) {
    return
  }
  const { w, h, px32 } = p
  const aged = age * (0.75 + 0.5 * hash(n, 370))
  const heat = aged < 0.28 ? 0 : aged < 0.8 ? 1 : aged < 1.9 ? 2 : 3
  const ink = INKS[!crown ? heat : heat < 2 ? Math.max(0, heat - 1) : 4]
  const thin = (1 - f) * (crown ? 1.1 : 1.75)
  /* It pales long before it is gone. */
  const share = Math.round(256 * 0.9 * smooth(1, 0.25, f) * (crown ? 0.5 : 1))
  const across = Math.floor(hash(n, 373) * RAGS) + RAGS * 4
  const down = Math.floor(hash(n, 374) * RAGS) + RAGS * 4
  const rr = wide * wide
  const top = Math.max(0, Math.ceil(y - wide))
  const end = Math.min(h - 1, Math.floor(y + wide))
  for (let j = top; j <= end; j++) {
    const v = j - y
    const row = ((v + down) & (RAGS - 1)) * RAGS
    const half = Math.sqrt(rr - v * v)
    const to = Math.min(w - 1, Math.floor(x + half))
    for (let i = Math.max(0, Math.ceil(x - half)); i <= to; i++) {
      const u = i - x
      if ((1 - (u * u + v * v) / rr) * thin > rags[row + ((u + across) & (RAGS - 1))]) {
        const o = j * w + i
        px32[o] = blended(px32[o], ink, share)
      }
    }
  }
}

