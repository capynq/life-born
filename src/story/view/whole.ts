import { clamp, mix, smooth } from '../base/math'
import { Soft } from '../base/soft'
import type { Ship } from '../flight/ship'
import type { Anchor } from '../system/anchor'
import { grown, type StorySystem } from '../system/storySystem'
import type { Camera } from './camera'
import type { Lens } from './lens'
import { FITS, GROWS, SIGN, WHOLE } from './whole.constants'

/* Where the sign of such a place stands: beside its world, on the side it is on. */
export function signAt(a: Pick<Anchor, 'x' | 'y' | 'world'>, l: Lens): { x: number; y: number } {
  const off = l.aside(a.x, a.y)
  const at = { x: l.x(a.x) + off.x, y: l.y(a.y) + off.y }
  if (a.world === null) {
    return at
  }
  const [x, y] = [l.wx(a.world), l.wy(a.world)]
  const d = Math.hypot(at.x - x, at.y - y) || 1
  const far = Math.max(d, l.wr(a.world) + SIGN.clear)
  return { x: x + ((at.x - x) / d) * far, y: y + ((at.y - y) / d) * far }
}

/* How far the view is drawn back from her toward the whole system: one picture that shrinks. The wheel moves it, and it ends there. */
export class Whole {
  /* Where nothing may move the view is there at once, and this lets one picture go over into the other. */
  cut: (() => void) | null = null
  /* He drew the view himself: it is his from then on. */
  drawn = false
  private to = 0
  private idle = 0
  private readonly at = new Soft(0, WHOLE.eager)
  private far = 1
  /* So many places stood by its worlds when `far` was taken. */
  private stood = -1

  constructor(private readonly system: StorySystem) {}

  /* How far from the sun anything of it is drawn once all of it is in the picture, where worlds, moons and what stands by them are farther out than they are. */
  private get outer(): number {
    const { system: { worlds, belts, anchors } } = this
    if (this.stood !== anchors.length) {
      this.stood = anchors.length
      const planets = worlds.filter(({ parent }) => parent === null).map((w) => {
        const by = anchors.filter((a) => a.world === w).map((a) => Math.hypot(a.x - w.x, a.y - w.y) * GROWS.worlds)
        return w.orbit + Math.max(w.room, grown(w, worlds.filter(({ parent }) => parent === w)).reach, ...by)
      })
      this.far = Math.max(1, ...planets, ...belts.map(({ r, wide }) => r + wide))
    }
    return this.far
  }

  /* 0 at her, 1 with all of it in the picture. */
  get x(): number {
    return this.at.x
  }

  /* It is that view now, and a click is a place in the system. */
  get open(): boolean {
    return this.at.x > WHOLE.from
  }

  /* It is not just the view from her, or it is about to leave that: what is close by her is not all there is to see, and nobody steps out of her. */
  get away(): boolean {
    return this.to > 0 || this.at.x > 0
  }

  /* On the way back to her, or there. */
  get leaves(): boolean {
    return this.to === 0
  }

  /* So many notches of the wheel, more than 0 away from her. */
  turn(notches: number): void {
    if (notches === 0) {
      return
    }
    this.idle = 0
    this.drawn = true
    this.to = this.cut !== null ? (notches > 0 ? 1 : 0) : clamp(this.to + notches * WHOLE.notch)
  }

  /* Back to where she is. */
  home(): void {
    this.to = 0
  }

  /* At once at her. */
  rest(): void {
    this.to = 0
    this.at.put(0)
  }

  step(dt: number): void {
    this.idle += dt
    if (this.to < WHOLE.least && this.idle > WHOLE.backS) {
      this.to = 0
    }
    if (this.cut !== null) {
      if (this.at.x !== this.to) {
        this.at.put(this.to)
        this.cut()
      }
      return
    }
    this.at.step(this.to, dt)
    if (this.to === 0 && this.at.x < WHOLE.home) {
      this.at.put(0)
    }
  }

  /* The zoom at which all of it, and she wherever she is, stands in the picture. */
  private zoom(w: number, h: number, s: Ship): number {
    const { outer } = this
    const wide = w / 2 - FITS.edge
    const high = (h - FITS.sill) / 2 - FITS.edge
    const most = outer * FITS.deep
    return Math.min(Math.min(wide, high) / outer, wide / clamp(Math.abs(s.x), 1, most), high / clamp(Math.abs(s.y), 1, most))
  }

  /* How much less than from her the view shows now, for all that is only near her. */
  aim(c: Camera, w: number, h: number, s: Ship): void {
    c.wide = this.at.x === 0 ? 1 : Math.pow(Math.min(1, (this.zoom(w, h, s) * c.far) / c.zoom), this.at.x)
  }

  /* The lens stands as her camera has it; the picture draws together from there until the sun is in its middle. Her own cell goes straight over, so everything keeps its place about her. */
  place(l: Lens, c: Camera, s: Ship): void {
    const f = this.at.x
    l.all = f
    if (f === 0) {
      return
    }
    const { w, h, px, py } = l
    const least = this.zoom(w, h, s)
    const full = Math.min(c.zoom, least * c.far)
    const z = Math.exp(mix(Math.log(c.zoom), Math.log(full), f))
    const grown = smooth(GROWS.from, 1, f)
    l.grow = Math.pow(GROWS.worlds, grown)
    l.sun = Math.pow(Math.max(1, GROWS.sun / (this.system.sunR * least)), grown)
    const x = mix(px, w / 2 + s.x * full, f)
    const y = mix(py, (h - FITS.sill) / 2 + s.y * full, f)
    l.hang(s.x, s.y, x, y, z, x, y)
    const off = l.aside(s.x, s.y)
    l.px += off.x
    l.py += off.y
  }
}
