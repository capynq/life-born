import { hash } from '../../base/math'
import type { End } from '../../line/swing'
import type { Solid } from '../walk/solid'
import { KINDS, ORDER, SCRAP, type Kind } from './line.constants'

export interface Piece extends End {
  is: Kind
  r: number
  turn: number
  spin: number
  home: { x: number; y: number }
  /* It went to pieces. */
  broken: boolean
  /* So far it may go before it could touch the hull. */
  open: number
  /* So long it has not moved. */
  owed: number
}

/* Where one of them struck, how hard, which way it was thrown back, whether it broke, and whether it was another one that it met. */
export interface Strike { x: number; y: number; hard: number; way: number; broke: boolean; both: boolean }

interface Him { x: number; y: number; vx: number; vy: number; braced: boolean }

/* What must stay where it is: the piece on his line, and all that is in the picture. */
interface Seen { held: Piece | null; sees(x: number, y: number, r: number): boolean }

/* Crates, plates and beams that float about a station: they strike the hull, each other and him, and what is thrown goes on for good. For one that broke or went too far another drifts at its place, once nobody sees where from. */
export class Scrap {
  readonly all: Piece[] = []
  readonly struck: Strike[] = []

  /* For calm eyes they hang still until something moves them. */
  constructor(private readonly on: Solid, calm: boolean) {
    const { mast } = on.plan
    const mid = mast === null ? (on.from + on.to) / 2 : mast.x0
    ORDER.slice(0, SCRAP.many).forEach((is, k) => {
      const at = this.room(mid, k, KINDS[is].r)
      if (at !== null) {
        const own = (salt: number): number => (calm ? 0 : hash(k, salt) - 0.5) * 2
        this.all.push({ is, ...KINDS[is], ...at, z: 0, vz: 0, vx: own(21) * SCRAP.own, vy: own(22) * SCRAP.own, turn: hash(k, 23) * 6, spin: own(24) * SCRAP.spin, home: at, broken: false, open: 0, owed: (k / SCRAP.many) * SCRAP.idle })
      }
    })
  }

  /* Always the same place for the same one. */
  private room(mid: number, k: number, r: number): { x: number; y: number } | null {
    const { on } = this
    for (let n = 0; n < SCRAP.tries; n++) {
      const x = mid + (hash(k * 61 + n, 11) - 0.5) * 2 * SCRAP.wide
      const roof = on.roofAt(Math.min(on.to, Math.max(on.from, x)))
      const y = roof - SCRAP.low - hash(k * 61 + n, 12) * (SCRAP.high - SCRAP.low)
      const wide = r + SCRAP.room
      const clear = [0, 1, 2, 3, 4, 5, 6, 7].every((q) => !on.hard(x + Math.cos(q) * wide, y + Math.sin(q) * wide)) && !on.within(x, y)
      if (clear && Math.abs(x - on.mastAt(y)) > wide + 8 && this.all.every((p) => Math.hypot(p.x - x, p.y - y) > p.r + wide + 12)) {
        return { x, y }
      }
    }
    return null
  }

  step(dt: number, him: Him, { held, sees }: Seen): void {
    this.struck.length = 0
    for (const p of this.all) {
      p.owed += dt
      if (p.owed >= SCRAP.idle || !this.idles(p, him, held)) {
        this.moves(p, him, held, sees)
        p.owed = 0
      }
    }
  }

  /* It only drifts, and he is not near: nobody sees whether it moves at every step. */
  private idles(p: Piece, him: Him, held: Piece | null): boolean {
    return p !== held && Math.hypot(p.vx, p.vy) < SCRAP.slow && Math.hypot(p.x - him.x, p.y - him.y) > p.r + SCRAP.wakes
  }

  /* For all the time it is owed. */
  private moves(p: Piece, him: Him, held: Piece | null, sees: Seen['sees']): void {
    const dt = p.owed
    const left = p.broken || (p !== held && Math.hypot(p.x - p.home.x, p.y - p.home.y) > SCRAP.far && !sees(p.x, p.y, p.r))
    if (left && !sees(p.home.x, p.home.y, p.r)) {
      Object.assign(p, p.home, { vx: 0, vy: 0, broken: false, open: 0 })
    }
    if (p.broken) {
      return
    }
    if (Math.hypot(p.vx, p.vy) < SCRAP.slow) {
      p.vx += (p.home.x - p.x) * SCRAP.home * dt
      p.vy += (p.home.y - p.y) * SCRAP.home * dt
    }
    p.turn += p.spin * dt
    this.go(p, dt)
    this.meets(p, him)
    for (const q of this.all) {
      if (q !== p) {
        this.bump(p, q)
      }
    }
  }

  private go(p: Piece, dt: number): void {
    const [x, y] = [p.x + p.vx * dt, p.y + p.vy * dt]
    const v = Math.hypot(p.vx, p.vy)
    if (v === 0) {
      return
    }
    /* Seen to be clear of the hull, it goes some way without another look. */
    if (p.open <= 0 && !this.near(x, y, p.r + SCRAP.open)) {
      p.open = SCRAP.open
    }
    p.open -= v * dt
    if (p.open > 0) {
      p.x = x
      p.y = y
      return
    }
    /* What of its rim comes to lie in the hull tells how that leans. */
    let [nx, ny] = [0, 0]
    for (let k = 0; k < 12; k++) {
      const [c, s] = [Math.cos((k / 12) * Math.PI * 2), Math.sin((k / 12) * Math.PI * 2)]
      if (this.on.hard(x + c * p.r * 0.8, y + s * p.r * 0.8)) {
        nx -= c
        ny -= s
      }
    }
    const n = Math.hypot(nx, ny)
    if (n < 1e-6) {
      p.x = x
      p.y = y
      return
    }
    nx /= n
    ny /= n
    const into = p.vx * nx + p.vy * ny
    if (into >= 0) {
      p.x = x
      p.y = y
      return
    }
    const along = -p.vx * ny + p.vy * nx
    p.vx = (p.vx - into * nx) * SCRAP.rubs - into * nx * SCRAP.back
    p.vy = (p.vy - into * ny) * SCRAP.rubs - into * ny * SCRAP.back
    p.spin = Math.max(-5, Math.min(5, p.spin * 0.6 + along * 0.02))
    this.tell(p.x - nx * p.r, p.y - ny * p.r, -into, Math.atan2(ny, nx), p)
  }

  private near(x: number, y: number, r: number): boolean {
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2
      if (this.on.hard(x + Math.cos(a) * r, y + Math.sin(a) * r)) {
        return true
      }
    }
    return false
  }

  private tell(x: number, y: number, hard: number, way: number, ...of: Piece[]): void {
    let broke = false
    for (const p of of) {
      if (p.is === 'crate' && hard > SCRAP.breaks) {
        p.broken = broke = true
      }
    }
    if (hard > 12) {
      this.struck.push({ x, y, hard, way, broke, both: of.length > 1 })
    }
  }

  private bump(p: Piece, q: Piece): void {
    if (p.broken || q.broken) {
      return
    }
    const [dx, dy] = [q.x - p.x, q.y - p.y]
    const d = Math.hypot(dx, dy) || 1
    const into = ((q.vx - p.vx) * dx + (q.vy - p.vy) * dy) / d
    if (d > (p.r + q.r) * 0.9 || into >= 0) {
      return
    }
    const j = (-into * (1 + SCRAP.back)) / (1 / p.mass + 1 / q.mass)
    const [nx, ny] = [dx / d, dy / d]
    p.vx -= (nx * j) / p.mass
    p.vy -= (ny * j) / p.mass
    q.vx += (nx * j) / q.mass
    q.vy += (ny * j) / q.mass
    p.spin -= into * SCRAP.whirls
    q.spin += into * SCRAP.whirls
    this.tell(p.x + nx * p.r, p.y + ny * p.r, -into, Math.atan2(ny, nx), p, q)
  }

  /* He and it push each other off, by their weight; with his boots on the hull he gives nothing. */
  private meets(p: Piece, him: Him): void {
    const [dx, dy] = [p.x - him.x, p.y - him.y]
    const d = Math.hypot(dx, dy) || 1
    const [nx, ny] = [dx / d, dy / d]
    const into = (p.vx - him.vx) * nx + (p.vy - him.vy) * ny
    if (d > p.r * 0.85 + SCRAP.him || into >= 0) {
      return
    }
    const w = him.braced ? 0 : 1
    const j = (-into * 1.3) / (1 / p.mass + w)
    p.vx += (nx * j) / p.mass
    p.vy += (ny * j) / p.mass
    him.vx -= nx * j * w
    him.vy -= ny * j * w
    p.spin += into * 0.01
  }
}
