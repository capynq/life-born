import { Kind } from '../../../sim/bodies'
import { BAYER, clamp, lighter, mix, packed, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Matter } from '../../sky/matter'
import { half, type SkyView } from '../../sky/view'
import { CLOUDS, HAZE, SERVES, THICK, TORN } from './haze.constants'
import { Torn } from './torn'

const N = HAZE.nodes
const NOTHING = 0.004
const COUNTS = new Map<number, number>([[Kind.Dust, HAZE.dust], [Kind.DarkMatter, HAZE.dark], [Kind.Star, HAZE.star], [Kind.Halo, HAZE.halo]])

/* Tone by tone and place in the dither. */
function inkTable(): Uint32Array {
  const { tones } = THICK
  const at = (f: number, q: number): number => {
    const x = f * (CLOUDS.length - 1)
    const k = Math.min(CLOUDS.length - 2, Math.floor(x))
    return Math.round(mix((CLOUDS[k] as RGB)[q], (CLOUDS[k + 1] as RGB)[q], x - k))
  }
  return Uint32Array.from({ length: tones + 1 }, (_, t) => packed(at(t / tones, 0), at(t / tones, 1), at(t / tones, 2)))
}

/* What little there is about her while the universe is young: soft clouds of light where its matter truly gathers. One grid over the whole box, so that it costs the same however much there is. */
export class Haze {
  /* Where most of it is by now, in shares of the box. */
  u = 0
  v = 0
  private heard: object | null = null
  private to = new Float32Array(N * N)
  private spare = new Float32Array(N * N)
  private readonly near = new Float32Array(N * N)
  private readonly now = new Float32Array(N * N)
  private readonly inks = inkTable()
  private readonly column = { at: new Float32Array(0), torn: new Int32Array(0) }
  private readonly torn = new Torn()
  /* The last picture of them alone, how old it is and for which view. */
  private sheet = new Uint32Array(0)
  private old = 0
  private readonly had = { u: 0, v: 0, box: 0, w: 0 }

  /* What tears the clouds is made a few rows a frame. */
  bake(): void {
    this.torn.bake()
  }

  /* Reads the universe anew when it has told something new. */
  take(m: Matter): void {
    const { now } = m
    if (this.heard === now || now.count === 0) {
      return
    }
    this.heard = now
    const { to } = this
    to.fill(0)
    let all = 0
    for (let k = 0; k < now.count; k++) {
      const much = COUNTS.get(now.kind[k])
      if (much === undefined) {
        continue
      }
      const x = (now.u[k] - Math.floor(now.u[k])) * N
      const y = (now.v[k] - Math.floor(now.v[k])) * N
      const i = Math.floor(x)
      const j = Math.floor(y)
      const fx = x - i
      const fy = y - j
      const right = (i + 1) % N
      const left = i % N
      const top = (j % N) * N
      const low = ((j + 1) % N) * N
      to[top + left] += much * (1 - fx) * (1 - fy)
      to[top + right] += much * fx * (1 - fy)
      to[low + left] += much * (1 - fx) * fy
      to[low + right] += much * fx * fy
      all += much
    }
    for (let k = 0; k < HAZE.smooths; k++) {
      this.soften()
    }
    const { near } = this
    near.set(this.to)
    for (let k = 0; k < HAZE.wider; k++) {
      this.soften()
    }
    for (let k = 0; k < near.length; k++) {
      this.to[k] = near[k] * (1 - HAZE.about) + this.to[k] * HAZE.about
    }
    this.lights(all / (N * N))
  }

  /* Each node takes a little of its neighbours; the box has no edge. */
  private soften(): void {
    const { to, spare } = this
    for (let j = 0; j < N; j++) {
      const up = ((j + N - 1) % N) * N
      const row = j * N
      const low = ((j + 1) % N) * N
      for (let i = 0; i < N; i++) {
        const l = (i + N - 1) % N
        const r = (i + 1) % N
        spare[row + i] = (to[row + i] * 4 + (to[row + l] + to[row + r] + to[up + i] + to[low + i]) * 2 + to[up + l] + to[up + r] + to[low + l] + to[low + r]) / 16
      }
    }
    this.to = spare
    this.spare = to
  }

  /* From matter to light, and the place that has the most of it; a near one counts more, so that the view does not jump. */
  private lights(even: number): void {
    const { to } = this
    let best = -1
    let most = 0
    for (let k = 0; k < to.length; k++) {
      const m = Math.max(0, to[k] / even - THICK.from)
      to[k] = (m / (m + THICK.half)) * THICK.most
      const far = Math.hypot(half(((k % N) + 0.5) / N - this.u), half((Math.floor(k / N) + 0.5) / N - this.v))
      const worth = to[k] * (1 - far)
      if (worth > most) {
        most = worth
        best = k
      }
    }
    if (best >= 0) {
      this.u = ((best % N) + 0.5) / N
      this.v = (Math.floor(best / N) + 0.5) / N
    }
  }

  step(dt: number): void {
    this.old += dt
    const { now, to } = this
    const f = 1 - Math.exp(-dt * HAZE.eager)
    for (let k = 0; k < now.length; k++) {
      now[k] += (to[k] - now[k]) * f
    }
  }

  /* The light at a place in the box, 0 to 1. */
  at(u: number, v: number): number {
    return this.now[(Math.floor((v - Math.floor(v)) * N) % N) * N + (Math.floor((u - Math.floor(u)) * N) % N)]
  }

  private columns(w: number, view: SkyView): void {
    const { column } = this
    if (column.at.length !== w) {
      column.at = new Float32Array(w)
      column.torn = new Int32Array(w)
    }
    for (let x = 0; x < w; x += 2) {
      const at = view.u + (x + 1 - w / 2) / view.box + 4
      column.at[x] = at * N
      column.torn[x] = Math.floor(at * TORN.across) & (TORN.side - 1)
    }
  }

  /* `a` 0 to 1 lets it come and go; `over` lays it over what is there, else it is the ground of the picture. */
  paint(s: Screen, view: SkyView, a: number, over: boolean): void {
    if (over) {
      this.cells(s, view, a, true)
      return
    }
    if (this.serves(s, view)) {
      s.px32.set(this.sheet)
      return
    }
    s.px32.fill(this.inks[0])
    this.cells(s, view, a, false)
    if (this.sheet.length !== s.px32.length) {
      this.sheet = new Uint32Array(s.px32.length)
    }
    this.sheet.set(s.px32)
    this.old = 0
    Object.assign(this.had, { u: view.u, v: view.v, box: view.box, w: s.w })
  }

  /* Whether nobody could tell the last picture from a new one. */
  private serves(s: Screen, { u, v, box }: SkyView): boolean {
    const { had } = this
    const moved = Math.max(Math.abs(half(u - had.u)), Math.abs(half(v - had.v))) * box + (Math.abs(box / had.box - 1) * s.w) / 2
    return this.old < SERVES.forS && had.w === s.w && this.sheet.length === s.px32.length && moved < SERVES.moved
  }

  /* Two cells by two at a time. */
  private cells(s: Screen, view: SkyView, a: number, over: boolean): void {
    const { w, h, px32 } = s
    if (a <= 0) {
      return
    }
    this.columns(w, view)
    const { now, inks, column, torn: { much: torn } } = this
    const { bent, thin, much, eats, side, across } = TORN
    for (let y = 0; y < h; y += 2) {
      const at = view.v + (y + 1 - h / 2) / view.box + 4
      const tear = (Math.floor(at * across) & (side - 1)) * side
      const deep = y + 1 < h ? w : 0
      for (let x = 0; x < w; x += 2) {
        const thread = torn[tear + column.torn[x]]
        /* The smoke also pulls the cloud's rim about: across by itself, down by what lies elsewhere in it. */
        const u = column.at[x] + (thread - 0.5) * bent
        const v = at * N + (torn[column.torn[x] * side + (tear >> TORN.bits)] - 0.5) * bent
        const i = u | 0
        const j = v | 0
        const top = (j & (N - 1)) * N
        const low = ((j + 1) & (N - 1)) * N
        const left = i & (N - 1)
        const right = (i + 1) & (N - 1)
        const p = now[top + left] + (now[top + right] - now[top + left]) * (u - i)
        const q = now[low + left] + (now[low + right] - now[low + left]) * (u - i)
        const all = p + (q - p) * (v - j)
        if (all < NOTHING) {
          continue
        }
        /* Thick clouds hold together, thin ones are all threads. */
        const m = clamp(all * (thin + much * thread) - eats * (1 - thread)) * a
        const ink = inks[Math.floor(m * THICK.tones + BAYER[((y >> 1) & 3) * 4 + ((x >> 1) & 3)])]
        const o = y * w + x
        const wide = x + 1 < w ? 1 : 0
        px32[o] = over ? lighter(px32[o], ink) : ink
        px32[o + wide] = px32[o]
        px32[o + deep] = px32[o]
        px32[o + deep + wide] = px32[o]
      }
    }
  }
}
