import { hash, mix } from '../../base/math'
import { PLACES } from '../within/places.constants'
import { GARDEN } from '../within/deeds/deeds.constants'
import { FLUNG, HOLE, LIGHT } from './breach.constants'
import type { Blown } from './wind'

/* A light thing on its way: `waits` seconds until the wind has it; `gone`: out through the hole. */
export interface Flying extends Blown { is: 'leaf' | 'page' | 'sock'; n: number; turn: number; spin: number; waits: number; gone: boolean; down: boolean }

const START: Readonly<Record<Flying['is'], (n: number) => { x: number; y: number }>> = {
  leaf: (n) => ({ x: GARDEN.stems[n % GARDEN.stems.length] + mix(-4, 4, hash(n, 81)), y: GARDEN.y - mix(4, 24, hash(n, 82)) }),
  page: (n) => ({ x: mix(PLACES.table.x0, PLACES.table.x1, hash(n, 83)), y: PLACES.table.y - 1 }),
  sock: (n) => ({ x: mix(20, 60, hash(n, 84)), y: mix(4, 30, hash(n, 85)) }),
}

/* What was not made fast in the room: leaves, what lay on the table, and the blanket of the bunk, which beats about in the hole until it slips through. */
export class Flung {
  readonly all: readonly Flying[] = Array.from({ length: FLUNG.leaves + FLUNG.pages + FLUNG.socks }, (_, n) => ({
    is: n < FLUNG.leaves ? 'leaf' as const : n < FLUNG.leaves + FLUNG.pages ? 'page' as const : 'sock' as const, n, x: 0, y: 0, vx: 0, vy: 0, turn: 0, spin: 0, waits: 0, gone: false, down: false,
  }))
  /* The blanket, from the end that flies first to its tail. */
  readonly cloth: readonly Blown[] = Array.from({ length: FLUNG.knots }, () => ({ x: 0, y: 0, vx: 0, vy: 0 }))
  /* It is all about the room. */
  flies = false
  private caughtS = -1
  private t = 0

  /* So many of its knots are outside. */
  get out(): number {
    return Math.max(0, this.caughtS - FLUNG.sticksS) / FLUNG.outS * this.cloth.length
  }

  constructor(private readonly calm: boolean) {}

  begin(): void {
    this.flies = true
    this.caughtS = -1
    this.t = 0
    for (const k of this.all) {
      Object.assign(k, START[k.is](k.n), { vx: 0, vy: 0, turn: hash(k.n, 86) * 6, spin: mix(-7, 7, hash(k.n, 87)) * (this.calm ? 0.2 : 1), waits: mix(0.05, k.is === 'leaf' ? 7 : 1.2, hash(k.n, 88) ** 2), gone: false, down: false })
    }
    this.cloth.forEach((k, n) => Object.assign(k, { x: PLACES.bunk.x1 - 2 - n * FLUNG.apart, y: PLACES.bunk.y - 3, vx: 0, vy: 0 }))
  }

  /* Somebody has tidied up. */
  over(): void {
    this.flies = false
  }

  /* `pulls`: the wind on one of them, true at the hole; `covered`: nothing goes out any more. */
  step(dt: number, pulls: (k: Blown, dt: number, heavy?: number) => boolean, covered: boolean, blows: boolean): void {
    if (!this.flies) {
      return
    }
    this.t += dt
    for (const k of this.all) {
      if (k.gone || (k.waits -= blows ? dt : 0) > 0) {
        continue
      }
      const there = pulls(k, dt, k.is === 'leaf' ? 1 : 1.5)
      if (there && covered) {
        k.vx *= -0.4
        k.vy = 12
      }
      k.gone = there && !covered
      this.moves(k, dt, blows ? 0.12 : 1)
      k.turn += k.spin * dt * (k.down ? 0 : 1)
    }
    this.streams(dt, pulls, covered, blows)
  }

  /* Paper and leaves do not drop, they sail. */
  private moves(k: Flying, dt: number, falls: number): void {
    k.vy += LIGHT.falls * falls * dt
    const slows = Math.exp(-dt * (falls === 1 ? 2.2 : 0.7))
    k.vx *= slows
    k.vy *= slows
    k.x += k.vx * dt + (falls === 1 && !k.down ? Math.sin(this.t * 3 + k.n) * 9 * dt : 0)
    k.y += k.vy * dt
    k.down = k.y >= LIGHT.floor
    if (k.down) {
      k.y = LIGHT.floor
      k.vx *= Math.exp(-dt * 6)
      k.vy = Math.min(0, k.vy)
    }
  }

  private streams(dt: number, pulls: (k: Blown, dt: number, heavy?: number) => boolean, covered: boolean, blows: boolean): void {
    const { cloth, calm } = this
    const loose = this.t > FLUNG.blanketS
    if (this.caughtS >= 0 && blows && !covered) {
      this.caughtS += dt
    }
    const { out } = this
    for (let n = 0; n < cloth.length; n++) {
      const k = cloth[n]
      if (n <= out && this.caughtS >= 0 && (n < out - 1 || (blows && !covered))) {
        Object.assign(k, { x: HOLE.x - 1, y: HOLE.y + 1, vx: 0, vy: 0 })
        continue
      }
      if (!loose) {
        continue
      }
      if (n === 0 && pulls(k, dt, 1.6) && !covered) {
        this.caughtS = Math.max(0, this.caughtS)
      }
      k.vy += LIGHT.falls * dt * (blows && !covered ? 0.55 : 1)
      if (blows && this.caughtS >= 0 && !calm) {
        k.vx += Math.sin(this.t * 17 - n * 1.2) * 260 * dt * (n / cloth.length)
        k.vy += Math.cos(this.t * 14 - n * 0.9) * 420 * dt * (n / cloth.length)
      }
      const slows = Math.exp(-dt * 2.4)
      k.vx *= slows
      k.vy *= slows
      k.x += k.vx * dt
      k.y = Math.min(LIGHT.floor - 1, k.y + k.vy * dt)
    }
    if (loose) {
      this.holds(dt)
    }
  }

  /* Its knots stay as far apart as they are. */
  private holds(dt: number): void {
    const { cloth } = this
    for (let n = 1; n < cloth.length; n++) {
      const [a, b] = [cloth[n - 1], cloth[n]]
      const [dx, dy] = [b.x - a.x, b.y - a.y]
      const d = Math.hypot(dx, dy) || 1
      const off = d - FLUNG.apart
      if (off <= 0) {
        continue
      }
      b.x -= (dx / d) * off
      b.y -= (dy / d) * off
      b.vx -= ((dx / d) * off * 0.35) / Math.max(dt, 0.004)
      b.vy -= ((dy / d) * off * 0.35) / Math.max(dt, 0.004)
    }
  }
}
