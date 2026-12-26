import { clamp, mix, smooth, turnTo } from '../base/math'
import { Soft } from '../base/soft'
import type { Anchor } from '../system/anchor'
import type { Field } from '../system/field'
import type { World } from '../system/storySystem'
import { AIMED, APPROACH, CALM, CATCH, CLOSES, FAR_SIZE, OUTWARD, PLACE } from './berth.constants'
import type { Plan } from './plans/plan'
import { seenFirst } from './view/eyes'
import { BEYOND } from './view/view.constants'

type Hull = Parameters<Anchor['hold']>[0]

/* Where the station's clamp is in space, and how she comes to lie at it. */
export class Berth implements Anchor {
  x = 0
  y = 0
  vx = 0
  vy = 0
  state: 'free' | 'drawn' | 'held' = 'free'
  known = false
  /* She has just left, and it lets her go. */
  private left = false
  private readonly soft = new Soft(0, APPROACH.eager)
  private drawnS = 0
  /* How far the picture has closed in on her where she lies. */
  private readonly closes = new Soft(0, CLOSES.eager)
  private heldS = 0
  /* How far the view was from where one sees it first, when he came back aboard. */
  readonly shift = { x: 0, y: 0 }
  /* What is left of the view here while it is drawn back from her. */
  private kept = 1
  private from = { x: 0, y: 0, heading: 0 }

  constructor(readonly world: World, private readonly plan: Plan) {
    this.move()
  }

  get holds(): boolean {
    return this.state !== 'free'
  }

  get near(): number {
    return (this.soft.x > 0.9985 ? 1 : clamp(this.soft.x)) * this.kept
  }

  /* All of it is there cell for cell, and he can step out. */
  get close(): number {
    const { x } = this.closes
    return this.plan.rests === undefined || x > 0.9985 ? 1 : x < 0.0015 ? 0 : x
  }

  get scale(): number {
    const { rests = 1 } = this.plan
    return this.close <= 0 ? rests : rests ** (1 - this.close)
  }

  move(): void {
    const { world: w } = this
    this.x = w.x + PLACE.x * w.r
    this.y = w.y + PLACE.y * w.r
    this.vx = w.vx
    this.vy = w.vy
  }

  /* How far off, in the world's radii. */
  private away(x: number, y: number): number {
    return Math.hypot(x - this.x, y - this.y) / this.world.r
  }

  calm(x: number, y: number, speed: number, out: Field): void {
    const { r } = this.world
    const q = (1 - smooth(CALM.near, CALM.far, this.away(x, y))) * (1 - smooth(APPROACH.fast, APPROACH.past, speed / r))
    out.still = q
    out.creep = CALM.pace * r
    out.vx = mix(out.vx, this.vx, q)
    out.vy = mix(out.vy, this.vy, q)
    out.ax *= 1 - q
    out.ay *= 1 - q
    out.air *= 1 - q
  }

  hold(s: Hull, dt: number): void {
    const d = this.away(s.x, s.y)
    const speed = Math.hypot(s.vx - this.vx, s.vy - this.vy) / this.world.r
    this.left &&= d < CATCH.again
    this.heldS = this.state === 'held' ? this.heldS + dt : 0
    this.closes.step(this.heldS > CLOSES.after ? 1 : 0, dt)
    const still = Math.exp(-dt * CLOSES.shift)
    this.shift.x *= still
    this.shift.y *= still
    if (this.state !== 'free') {
      this.draw(s, dt)
      return
    }
    const { far, near, fast, past } = APPROACH
    this.soft.step((1 - smooth(near, far, d)) * (1 - smooth(fast, past, speed)), dt)
    if (!this.left && d < CATCH.at && speed < CATCH.slow) {
      this.state = 'drawn'
      this.drawnS = 0
      this.from = { x: s.x - this.x, y: s.y - this.y, heading: s.heading }
    }
  }

  private draw(s: Hull, dt: number): void {
    this.soft.step(1, dt)
    this.drawnS += dt
    const f = smooth(0, 1, this.drawnS / CATCH.overS)
    s.x = this.x + this.from.x * (1 - f)
    s.y = this.y + this.from.y * (1 - f)
    s.vx = this.vx
    s.vy = this.vy
    s.heading = this.from.heading + turnTo(this.from.heading, -Math.PI / 2) * f
    s.turn = 0
    if (f >= 1) {
      this.state = 'held'
    }
  }

  /* He is back in her: the view goes home from where it was. */
  comes({ x, y }: { x: number; y: number }): void {
    this.shift.x = x
    this.shift.y = y
  }

  /* The clamp lets go of her. */
  loose(): void {
    this.state = 'free'
    this.left = true
  }

  bend(view: { x: number; y: number; zoom: number; readonly out: number }, w: number, h: number): void {
    this.kept = smooth(OUTWARD, 1, view.out)
    const k = this.near
    if (k <= 0) {
      return
    }
    const z = Math.exp(mix(Math.log(view.zoom), Math.log(BEYOND.r / this.world.r), k))
    const { plan: { eyes, dock }, scale, close, shift } = this
    const first = seenFirst(this.plan, w, h)
    /* On the same cells as `Eyes.left` and `Eyes.top`, for every size of the picture. */
    const bx = Math.round(dock.x * scale) - Math.round((mix(eyes.x, first.x, close) + shift.x) * scale - w / 2)
    const by = Math.round(dock.y * scale) - Math.round((mix(eyes.y, first.y, close) + shift.y) * scale - h / 2)
    view.x = mix(view.x, this.x + (w / 2 - bx) / z, k)
    view.y = mix(view.y, this.y + (h / 2 - by) / z, k)
    view.zoom = z
  }

  /* How large the station is in the picture, 1 for its own cells; `zoom` is that of the picture. */
  size(zoom: number): number {
    const k = this.near
    const far = Math.min(FAR_SIZE.most, FAR_SIZE.at * zoom ** FAR_SIZE.power)
    return k >= 1 ? this.scale : Math.exp(mix(Math.log(far), Math.log(this.scale), k))
  }

  middle(zoom: number): { x: number; y: number } {
    const g = this.size(zoom) / zoom
    const { dock } = this.plan
    return { x: this.x - dock.x * g, y: this.y - dock.y * g }
  }

  aimed(x: number, y: number, zoom: number, bare = Infinity): { x: number; y: number } | null {
    const gap = this.gap(x, y, zoom)
    return gap < Infinity && gap <= bare ? this : null
  }

  /* How far beside it a place in space is, in cells of that picture; endless if it is not meant when one points there. */
  gap(x: number, y: number, zoom: number): number {
    const { aimed } = this.plan
    const g = this.size(zoom)
    const at = this.middle(zoom)
    const dx = Math.max(0, Math.abs(x - at.x) * zoom - aimed.x * g)
    const dy = Math.max(0, Math.abs(y - at.y) * zoom - aimed.y * g)
    return this.state === 'free' && !this.left && Math.max(dx, dy) < AIMED ? Math.hypot(dx, dy) : Infinity
  }
}
