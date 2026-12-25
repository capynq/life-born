import { Kind } from '../../sim/bodies'
import { GAME_MASS_PER_SUN } from '../../systems/star'
import type { FrameData } from '../../worker/protocol'

const FIRST_ROOM = 4096
/* A gap between two frames is taken as at most this long. */
const GAP_S = 0.6

/* One moment of the universe's bodies, by where they are in the box, 0 to 1 a side. */
interface Moment {
  count: number
  id: Uint32Array
  kind: Uint8Array
  u: Float32Array
  v: Float32Array
  suns: Float32Array
  born: Float64Array
}

const momentOf = (n: number): Moment => ({ count: 0, id: new Uint32Array(n), kind: new Uint8Array(n), u: new Float32Array(n), v: new Float32Array(n), suns: new Float32Array(n), born: new Float64Array(n) })

const half = (d: number): number => d - Math.round(d)

/* The universe as its last two frames told it, between which the picture glides. Nothing of a frame is kept: frames go back to the simulation. */
export class Matter {
  now = momentOf(FIRST_ROOM)
  /* Where each body of `now` came from since the frame before. */
  private du = new Float32Array(FIRST_ROOM)
  private dv = new Float32Array(FIRST_ROOM)
  private before = momentOf(FIRST_ROOM)
  private place = new Int32Array(FIRST_ROOM * 4)
  private at = -1
  private gap = 0.1
  /* A side of the box in the game's own units. */
  period = 1
  /* 0 at the frame before, 1 at the last. */
  share = 1

  take(f: FrameData, nowS: number): void {
    const was = this.now
    const b = this.before.id.length < f.count ? momentOf(f.count * 2) : this.before
    this.before = was
    this.now = b
    if (this.du.length < b.id.length) {
      this.du = new Float32Array(b.id.length)
      this.dv = new Float32Array(b.id.length)
    }
    this.index(was)
    this.period = f.period || 1
    b.count = f.count
    const first = was.count === 0
    for (let i = 0; i < f.count; i++) {
      b.id[i] = f.id[i]
      b.kind[i] = f.kind[i]
      b.u[i] = f.x[i] / this.period
      b.v[i] = f.y[i] / this.period
      b.suns[i] = f.mass[i] / GAME_MASS_PER_SUN
      const old = this.find(was, f.id[i])
      b.born[i] = old < 0 || was.kind[old] !== b.kind[i] ? (first ? -9 : nowS) : was.born[old]
      this.du[i] = old < 0 ? 0 : half(was.u[old] - b.u[i])
      this.dv[i] = old < 0 ? 0 : half(was.v[old] - b.v[i])
    }
    this.gap = this.at < 0 ? this.gap : Math.min(GAP_S, Math.max(0.02, nowS - this.at))
    this.at = nowS
  }

  step(nowS: number): void {
    this.share = Math.min(1, (nowS - this.at) / this.gap)
  }

  u(i: number): number {
    return this.now.u[i] + this.du[i] * (1 - this.share)
  }

  v(i: number): number {
    return this.now.v[i] + this.dv[i] * (1 - this.share)
  }

  /* The body of this name, or -1. */
  of(id: number): number {
    const { now } = this
    for (let i = 0; i < now.count; i++) {
      if (now.id[i] === id) {
        return i
      }
    }
    return -1
  }

  /* The middle of the thickest crowd of stars, a near one before a far one: what the view leans to. */
  heart(from = { u: 0.5, v: 0.5 }): { u: number; v: number } | null {
    const { count, kind, u, v } = this.now
    let best = -1
    let most = 0
    for (let i = 0; i < count; i++) {
      if (kind[i] !== Kind.Star) {
        continue
      }
      let near = 0
      for (let j = 0; j < count; j++) {
        if (kind[j] === Kind.Star && Math.abs(half(u[j] - u[i])) + Math.abs(half(v[j] - v[i])) < 0.05) {
          near++
        }
      }
      near *= 1 - Math.hypot(half(u[i] - from.u), half(v[i] - from.v))
      if (near > most) {
        most = near
        best = i
      }
    }
    return best < 0 ? null : { u: u[best], v: v[best] }
  }

  private index(m: Moment): void {
    if (this.place.length < m.id.length * 4) {
      this.place = new Int32Array(m.id.length * 4)
    }
    this.place.fill(-1)
    const n = this.place.length
    for (let i = 0; i < m.count; i++) {
      let k = m.id[i] % n
      while (this.place[k] >= 0) {
        k = (k + 1) % n
      }
      this.place[k] = i
    }
  }

  private find(m: Moment, id: number): number {
    const n = this.place.length
    for (let k = id % n; this.place[k] >= 0; k = (k + 1) % n) {
      if (m.id[this.place[k]] === id) {
        return this.place[k]
      }
    }
    return -1
  }
}
