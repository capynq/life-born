import { clamp, hash, hex, mix, smooth, TAU, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { FRAME, PANE, PLATE, STAINED } from '../look/look.constants'
import { FLOTSAM, GLINT, SPARKS, WRECK } from './alive.constants'
import { paintBreath, type Vent } from './breath'

const EMBER: RGB = hex('#ffb066')
const PALE: RGB = hex('#ffe9c4')
const STAR: RGB = [220, 232, 255]
const DIM = 0.62
const STILL = 3.4

const shade = (c: RGB, by: number): RGB => [c[0] * by, c[1] * by, c[2] * by]
const CELLS = { line: shade(PANE[0], 0.9), low: shade(PANE[2], DIM), high: shade(PANE[3], DIM), frame: shade(FRAME[3], DIM), back: shade(FRAME[1], 0.8) }
const METALS: readonly RGB[] = [shade(PLATE[1], DIM), shade(PLATE[2], DIM), shade(STAINED[1], DIM), shade(FRAME[2], DIM)]
const between = ([a, b]: readonly [number, number], k: number): number => mix(a, b, k)

/* One piece: which one, how far it has turned, how much of it one sees, its size. */
interface Bit { k: number; w: number; a: number; wide: number; high: number }

/* What still stirs about a dead station, with nobody there. Everything comes out of the time alone. */
export class Wreck {
  private readonly knock: Vent
  private t = 0
  private readonly held: Bit = { k: 0, w: 0, a: 1, wide: 1, high: 1 }

  constructor(private readonly kind: keyof typeof WRECK, private readonly calm: boolean) {
    const { x, y, dx, dy, everyS } = WRECK[kind].knocks
    /* The dust of a knock flies as the piece comes. */
    this.knock = { x, y, dx, dy, everyS, at: 0 }
  }

  step(dt: number): void {
    this.t += dt
  }

  private get now(): number {
    return this.calm ? STILL : this.t
  }

  /* What drifts behind it. */
  behind(s: Screen, X: number, Y: number, g: number): void {
    this.drifts(s, X, Y, g, this.now, false)
  }

  over(s: Screen, X: number, Y: number, g: number): void {
    const t = this.now
    if (g > 0.12) {
      this.swings(s, X, Y, g, t)
      this.knocks(s, X, Y, g, t)
      this.drifts(s, X, Y, g, t, true)
      this.sparks(s, X, Y, g, t)
    }
    this.glints(s, X, Y, g, t)
  }

  /* Pieces on slow rounds, near the station for one half of the way and behind it for the other. */
  private drifts(s: Screen, X: number, Y: number, g: number, t: number, front: boolean): void {
    if (g < 0.12) {
      return
    }
    for (let k = 0; k < FLOTSAM.n; k++) {
      const w = (t / between(FLOTSAM.roundS, hash(k, 11)) + hash(k, 12)) * TAU
      const near = Math.sin(w)
      if (near > 0 !== front) {
        continue
      }
      const far = between(FLOTSAM.far, hash(k, 13))
      const lean = (hash(k, 14) - 0.5) * 1.2
      const [i, j] = [Math.cos(w) * far, near * far * FLOTSAM.flat * (hash(k, 15) - 0.3)]
      const x = 40 + i * Math.cos(lean) - j * Math.sin(lean)
      const y = i * Math.sin(lean) + j * Math.cos(lean) - 20
      const size = 1 + 0.25 * near
      this.piece(s, X + x * g, Y + y * g, g * size, this.bit(k, (t / between(FLOTSAM.turnS, hash(k, 16))) * TAU, front ? 1 : 0.7, 4 + hash(k, 17) * 9, 2 + hash(k, 18) * 5))
    }
  }

  private bit(k: number, w: number, a: number, wide: number, high: number): Bit {
    return Object.assign(this.held, { k, w, a, wide, high })
  }

  /* A torn bit of plate that tumbles: broad, then on its edge. */
  private piece(s: Screen, x: number, y: number, z: number, { k, w, a, wide, high }: Bit): void {
    const [c, n] = [Math.cos(w * 0.4 + k), Math.sin(w * 0.4 + k)]
    const flat = Math.cos(w)
    const [W, H] = [wide * z, Math.max(0.8, high * z * Math.abs(flat))]
    const R = Math.ceil(Math.max(W, H))
    if (x < -R || y < -R || x > s.w + R || y > s.h + R) {
      return
    }
    const ink = METALS[k % METALS.length]
    const [x0, y0] = [Math.round(x), Math.round(y)]
    for (let j = -R; j <= R; j++) {
      for (let i = -R; i <= R; i++) {
        const u = i * c + j * n
        const v = -i * n + j * c
        if (Math.abs(u) <= W / 2 + 0.5 && Math.abs(v) <= H / 2 + 0.4 && !(u > W * 0.15 && v > H * 0.1 && hash(k, 19) > 0.4)) {
          s.ink(x0 + i, y0 + j, flat < 0 ? CELLS.back : v < 0 ? PLATE[2] : ink, a * (flat > 0.93 && v < 0 ? 1 : 0.85))
        }
      }
    }
  }

  /* One piece comes back to the hull again and again, and knocks. */
  private knocks(s: Screen, X: number, Y: number, g: number, t: number): void {
    const { x, y, dx, dy, far, everyS, wide, high } = WRECK[this.kind].knocks
    const p = ((t % everyS) + everyS) % everyS / everyS
    const off = far * Math.sin(p * Math.PI) ** 0.85 + high
    this.piece(s, X + (x + dx * off) * g, Y + (y + dy * off) * g, g, this.bit(3, p * TAU * 1.5 + 0.6, 1, wide, high))
    paintBreath(s, this.knock, X, Y, g, t)
  }

  /* A panel by its last hinge: it swings out, slows down, comes back, and shivers where it strikes. */
  private swings(s: Screen, X: number, Y: number, g: number, t: number): void {
    const { x, y, wide, high, everyS, turns, rests } = WRECK[this.kind].swings
    const p = ((t % everyS) + everyS) % everyS / everyS
    const shiver = p < 0.12 ? Math.sin(p * 210) * 0.035 * (1 - p / 0.12) : 0
    const w = rests - turns * Math.sin(p * Math.PI) + shiver
    const [c, n] = [Math.cos(w), Math.sin(w)]
    const reach = Math.ceil(Math.hypot(wide, high) * g)
    const [x0, y0] = [Math.round(X + x * g), Math.round(Y + y * g)]
    if (x0 < -reach || y0 < -reach || x0 > s.w + reach || y0 > s.h + reach) {
      return
    }
    for (let j = -reach; j <= reach; j++) {
      for (let i = -reach; i <= reach; i++) {
        const a = (i * c + j * n) / g
        const b = (-i * n + j * c) / g + wide / 2
        if (a < 0 || a >= high || b < 0 || b >= wide || (a > high - 13 && b > wide * 0.55 + (a % 5) - 2)) {
          continue
        }
        const edge = a < 1.2 || b < 1.2 || b > wide - 1.4 || a > high - 1.4
        const cell = hash(Math.floor(a / 7) * 9 + Math.floor(b / 6), 5)
        s.ink(x0 + i, y0 + j, edge ? CELLS.frame : cell < 0.16 ? CELLS.back : a % 7 < 1 || b % 6 < 1 ? CELLS.line : cell > 0.78 ? CELLS.high : CELLS.low)
      }
    }
  }

  /* There is still a little left in the cable: now and then, and never twice in a second. */
  private sparks(s: Screen, X: number, Y: number, g: number, t: number): void {
    const { sparks } = WRECK[this.kind]
    if (sparks === null || this.calm) {
      return
    }
    const round = Math.floor(t / sparks.everyS)
    const late = hash(round, 21) * (sparks.everyS - 2)
    const age = (t - round * sparks.everyS - late) / SPARKS.lastsS
    if (age < 0 || age > 1) {
      return
    }
    const [x, y] = [X + sparks.x * g, Y + sparks.y * g]
    s.glow(x, y, 4 + 16 * g, EMBER, 0.55 * (1 - age) ** 2, 5)
    for (let k = 0; k < SPARKS.n; k++) {
      const w = hash(k, round) * TAU
      const out = SPARKS.flies * hash(k, round + 5) * (1 - (1 - age) ** 2) * g
      s.ink(x + Math.cos(w) * out, y + Math.sin(w) * out, age < 0.4 ? PALE : EMBER, SPARKS.a * (1 - age))
    }
  }

  /* As it turns a little in its orbit, glass here and there catches the star. */
  private glints(s: Screen, X: number, Y: number, g: number, t: number): void {
    const { glints } = WRECK[this.kind]
    const round = Math.floor(t / GLINT.everyS)
    const age = (t - round * GLINT.everyS) / GLINT.lastsS
    if (age > 1) {
      return
    }
    const [i, j] = glints[Math.floor(hash(round, 31) * glints.length)]
    const [x, y] = [X + i * g, Y + j * g]
    const a = smooth(0, 0.4, age) * (1 - smooth(0.4, 1, age))
    const long = (3 + GLINT.long * clamp(g * 2)) * a
    s.beam(x - long, y, x + long, y, STAR, 0.5 * a)
    s.beam(x, y - long, x, y + long, STAR, 0.5 * a)
    s.glow(x, y, 2 + long * 0.7, STAR, 0.7 * a, 4)
  }
}
