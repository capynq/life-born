import { clamp, mix, smooth, turnTo } from '../base/math'
import { Soft } from '../base/soft'
import type { Anchor } from '../system/anchor'
import type { Field } from '../system/field'
import type { World } from '../system/storySystem'
import { AIMED, APPROACH, CALM, CATCH, CLOSES, FAR_SIZE, GREETS, OUTWARD, PLACE } from './berth.constants'
import type { Plan } from './plans/plan'
import { StationZoom } from './zoom/stationZoom'
import { seenFirst } from './view/eyes'
import { worldR } from './view/beyond'

type Hull = Parameters<Anchor['hold']>[0]

/* Where the station's clamp is in space, and how she comes to lie at it. */
export class Berth implements Anchor {
  x = 0
  y = 0
  vx = 0
  vy = 0
  state: 'free' | 'drawn' | 'held' = 'free'
  known = false
  /* How much of it there is to be seen: she is neither held up by it nor drawn to it before that is all. */
  there = 1
  /* He waits to step out. */
  hurries = false
  /* She has just left, and it does not draw her back by itself. */
  private left = false
  /* How fast she moves against it, in the world's radii. */
  private speed = 0
  private readonly soft = new Soft(0, APPROACH.eager)
  private drawnS = 0
  /* How far the view was from where one sees it first, when he came back aboard. */
  readonly shift = { x: 0, y: 0 }
  /* What is left of the view here while it is drawn back from her. */
  private kept = 1
  private from = { x: 0, y: 0, heading: 0 }

  constructor(readonly world: World, private readonly plan: Plan, readonly zoom = new StationZoom(plan)) {
    this.move()
  }

  get holds(): boolean {
    return this.state !== 'free'
  }

  /* She can be asked for: not while she hurries off, nor as long as neither it nor its sign is to be seen. */
  private get open(): boolean {
    return this.state === 'free' && (this.there === 1 || this.known) && (!this.left || this.speed < CATCH.slow)
  }

  /* She has just left and is under way: she can be asked for, but is not told so. */
  get parts(): boolean {
    return this.left && this.speed > CATCH.parts
  }

  /* She is so near that the key at her hand brings her here. */
  within({ x, y }: { x: number; y: number }, radii: number): boolean {
    return this.open && this.away(x, y) < radii
  }

  /* She is on her way here, however lately she left. */
  wanted(): void {
    this.left = false
  }

  get near(): number {
    return (this.soft.x > 0.9985 ? 1 : clamp(this.soft.x)) * this.kept
  }

  /* From all of it, 0, to its own cells, 1. */
  private get close(): number {
    return StationZoom.close(this.scale, this.zoom.least)
  }

  /* From nearer than its own cells it is the station's own picture. */
  get scale(): number {
    return Math.min(1, this.zoom.z)
  }

  move(): void {
    const { world: w } = this
    this.x = w.x + PLACE.x * w.r
    this.y = w.y + PLACE.y * w.r
    this.vx = w.vx
    this.vy = w.vy
  }

  /* How far off, in the world's radii. */
  away(x: number, y: number): number {
    return Math.hypot(x - this.x, y - this.y) / this.world.r
  }

  calm(x: number, y: number, speed: number, out: Field): void {
    const { r } = this.world
    const q = (1 - smooth(CALM.near, CALM.far, this.away(x, y))) * (1 - smooth(APPROACH.fast, APPROACH.past, speed / r)) * this.there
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
    this.speed = speed
    if (this.state !== 'free') {
      this.zoom.step(dt, this.state === 'held')
    } else if (this.near <= 0) {
      this.zoom.fresh()
    }
    const still = Math.exp(-dt * CLOSES.shift)
    this.shift.x *= still
    this.shift.y *= still
    if (this.state !== 'free') {
      this.draw(s, dt)
      return
    }
    const { far, near, fast, past } = APPROACH
    this.soft.step((1 - smooth(near, far, d)) * (1 - smooth(fast, past, speed)) * this.there, dt)
    if (this.there === 1 && !this.left && d < CATCH.at && speed < CATCH.slow) {
      this.state = 'drawn'
      this.drawnS = 0
      this.from = { x: s.x - this.x, y: s.y - this.y, heading: s.heading }
    }
  }

  private draw(s: Hull, dt: number): void {
    this.soft.step(1, this.hurries ? dt * CATCH.haste : dt)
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

  /* The view from here is that of him out there, who has this in the middle of a picture of that size; back in her it goes home from there. */
  comes({ x, y }: { x: number; y: number }, w: number, h: number): void {
    const from = this.middleOf(w, h)
    this.shift.x = x - from.x
    this.shift.y = y - from.y
  }

  private middleOf(w: number, h: number): { x: number; y: number } {
    const { plan: { eyes }, close } = this
    const first = seenFirst(this.plan, w, h)
    return { x: mix(eyes.x, first.x, close), y: mix(eyes.y, first.y, close) }
  }

  /* The clamp lets go of her. */
  loose(): void {
    this.state = 'free'
    this.hurries = false
    this.left = true
    this.speed = 0
  }

  bend(view: { x: number; y: number; zoom: number; readonly out: number }, w: number, h: number): void {
    this.kept = smooth(OUTWARD, 1, view.out)
    const k = this.near
    if (k <= 0) {
      return
    }
    const z = Math.exp(mix(Math.log(view.zoom), Math.log(worldR(this.close) / this.world.r), k))
    const { plan: { dock }, scale, shift } = this
    const from = this.middleOf(w, h)
    /* On the same cells as `Eyes.left` and `Eyes.top`, for every size of the picture. */
    const bx = Math.round(dock.x * scale) - Math.round((from.x + shift.x) * scale - w / 2)
    const by = Math.round(dock.y * scale) - Math.round((from.y + shift.y) * scale - h / 2)
    view.x = mix(view.x, this.x + (w / 2 - bx) / z, k)
    view.y = mix(view.y, this.y + (h / 2 - by) / z, k)
    view.zoom = z
  }

  /* How large the station is in the picture, 1 for its own cells; `zoom` is that of the picture. It keeps its measure beside worlds and moons until the view is nearly there. */
  size(zoom: number): number {
    const k = this.near
    const { rests, box } = this.plan
    const far = ((rests === undefined ? FAR_SIZE.post : FAR_SIZE.great) * this.world.r * zoom) / box.w
    return k >= 1 ? this.scale : Math.exp(mix(Math.log(far), Math.log(this.scale), k ** GREETS))
  }

  middle(zoom: number): { x: number; y: number } {
    const g = this.size(zoom) / zoom
    const { dock } = this.plan
    return { x: this.x - dock.x * g, y: this.y - dock.y * g }
  }

  /* All of what stands there: its middle in space, and how far it reaches in the picture. */
  about(zoom: number): { x: number; y: number; r: number } {
    const { box } = this.plan
    return { ...this.middle(zoom), r: (Math.hypot(box.w, box.h) / 2) * this.size(zoom) }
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
    return this.open && Math.max(dx, dy) < AIMED ? Math.hypot(dx, dy) : Infinity
  }
}
