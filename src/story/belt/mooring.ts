import { clamp, mix, smooth, turnTo } from '../base/math'
import { Soft } from '../base/soft'
import { OUTWARD } from '../station/berth.constants'
import type { Answerer, Force, Target } from '../force/force'
import type { Anchor } from '../system/anchor'
import type { Field } from '../system/field'
import { APPROACH, CALM, CATCH, FREE, KIN, KNOCK, OWN, RIGHTS, STAND, UNDER } from './belt.constants'
import { moveFamily, type Great } from './family'
import { Mouth } from './mouth'

type Hull = Parameters<Anchor['hold']>[0]
type View = Parameters<Anchor['bend']>[0]

/* Among the great rocks of a belt: how the view comes closer, how hard they are, and how one answers a pull: it is she who is drawn to it. */
export class Mooring implements Anchor, Answerer {
  readonly world = null
  readonly scale = 1
  x = 0
  y = 0
  vx = 0
  vy = 0
  state: 'free' | 'drawn' | 'held' = 'free'
  /* A rock of many has no sign of its own. */
  readonly known = false
  /* The rock nearest to her, and how far its side is. */
  by: Great
  off = Infinity
  /* How far she has come round to where she hangs, 0 to 1. */
  drawn = 0
  private left = false
  private readonly soft = new Soft(0, APPROACH.eager)
  private readonly frame = new Soft(0, APPROACH.eager)
  private readonly kin = new Soft(0, KIN.eager)
  private kept = 1
  private readonly ship = { x: 0, y: 0, vx: 0, vy: 0, heading: 0 }
  private readonly mouths: Map<Great, Mouth>
  private from = { way: 0, far: 0, turn: 0, heading: 0, near: 0, frame: 0 }

  /* `struck`: she ran into one, there and so hard. */
  constructor(readonly family: readonly Great[], private readonly struck: (x: number, y: number, force: number) => void) {
    this.by = family[0]
    this.mouths = new Map(family.map((g) => [g, new Mouth(g, this.ship)]))
    this.move(0)
  }

  get holds(): boolean {
    return this.state !== 'free'
  }

  get near(): number {
    return clamp(this.soft.x) * this.kept
  }

  /* Where she hangs, from the rock's middle, in steps of space. */
  private get clamp(): { x: number; y: number } {
    return { x: STAND.x / OWN, y: (Math.round(this.by.line.top(STAND.x)) - STAND.up) / OWN }
  }

  move(t: number): void {
    moveFamily(this.family, t)
    const { by, clamp: at } = this
    this.x = by.x + at.x
    this.y = by.y + at.y
    this.vx = by.vx
    this.vy = by.vy
  }

  /* How far off a rock's side is. */
  private away(g: Great, x: number, y: number): number {
    return Math.hypot(x - g.x, y - g.y) - g.line.reach(Math.atan2(y - g.y, x - g.x) - g.turn) / OWN
  }

  private nearest(x: number, y: number): { g: Great; d: number } {
    let g = this.family[0]
    let d = Infinity
    for (const k of this.family) {
      const far = Math.hypot(x - k.x, y - k.y) > d + k.wide * 1.1 ? Infinity : this.away(k, x, y)
      if (far < d) {
        d = far
        g = k
      }
    }
    return { g, d }
  }

  calm(x: number, y: number, speed: number, out: Field): void {
    const { d } = this.nearest(x, y)
    if (d > KIN.far) {
      return
    }
    const among = (1 - smooth(KIN.near, KIN.far, d)) * (1 - smooth(KIN.slow, KIN.fast, speed))
    const q = (1 - smooth(CALM.near, CALM.far, d)) * (1 - smooth(APPROACH.fast, APPROACH.past, speed))
    const k = Math.max(among, q)
    out.still = Math.max(among * KIN.still, q)
    out.creep = mix(KIN.creep, CALM.pace, q)
    out.vx = mix(out.vx, this.vx, k)
    out.vy = mix(out.vy, this.vy, k)
  }

  hold(s: Hull, dt: number): void {
    if (this.state !== 'free') {
      this.draw(s, dt)
      this.see(s)
      return
    }
    const { g, d } = this.nearest(s.x, s.y)
    this.by = g
    this.off = d
    const speed = Math.hypot(s.vx - g.vx, s.vy - g.vy)
    this.left &&= d < CATCH.again
    const slow = 1 - smooth(APPROACH.fast, APPROACH.past, speed)
    this.kin.step((1 - smooth(KIN.near, KIN.far, d)) * (1 - smooth(KIN.slow, KIN.fast, speed)), dt)
    this.soft.step((1 - smooth(APPROACH.near, APPROACH.far, d)) * slow * FREE.near, dt)
    this.frame.step(0, dt)
    this.roll(dt, d, slow)
    this.shove(s, g, d)
    this.see(s)
  }

  /* A pull on something so great draws whoever pulls; places are steps of space here. */
  aim(force: Force, x: number, y: number, reach: number): Target | null {
    if (force !== 'pull' || this.state !== 'free' || this.left) {
      return null
    }
    const { g, d } = this.nearest(x, y)
    const { ship } = this
    return {
      at: { col: g.x, row: g.y }, off: Math.max(0, d), stand: { col: x, row: y },
      near: ({ col, row }) => this.away(g, col, row) < reach && Math.hypot(ship.vx - g.vx, ship.vy - g.vy) < CATCH.slow,
      hit: () => this.grip(g),
      over: () => this.state !== 'free',
    }
  }

  private grip(g: Great): void {
    const { ship } = this
    this.by = g
    this.state = 'drawn'
    this.drawn = 0
    this.from = { way: Math.atan2(ship.y - g.y, ship.x - g.x), far: Math.hypot(ship.x - g.x, ship.y - g.y), turn: turnTo(0, g.turn), heading: ship.heading, near: this.soft.x, frame: this.frame.x }
  }

  /* Where she is and how she goes at this moment. */
  see(s: Hull): void {
    this.ship.x = s.x
    this.ship.y = s.y
    this.ship.vx = s.vx
    this.ship.vy = s.vy
    this.ship.heading = s.heading
  }

  /* They turn by themselves; the one she comes to turns the side up that she will hang on. */
  private roll(dt: number, d: number, slow: number): void {
    const q = (1 - smooth(CATCH.rests * 1.4, APPROACH.far * 0.7, d)) * slow
    for (const g of this.family) {
      g.turn += (g === this.by ? mix(g.spin, clamp(turnTo(g.turn, 0) * RIGHTS.eager, -RIGHTS.most, RIGHTS.most), q) : g.spin) * dt
    }
  }

  private shove(s: Hull, g: Great, d: number): void {
    const deep = KNOCK.half - d
    if (deep <= 0) {
      return
    }
    const far = Math.hypot(s.x - g.x, s.y - g.y) || 1
    const nx = (s.x - g.x) / far
    const ny = (s.y - g.y) / far
    s.x += nx * deep
    s.y += ny * deep
    const into = -((s.vx - g.vx) * nx + (s.vy - g.vy) * ny)
    if (into > 0) {
      s.vx += nx * into * (1 + KNOCK.back)
      s.vy += ny * into * (1 + KNOCK.back)
      this.struck(s.x - nx * KNOCK.half, s.y - ny * KNOCK.half, into)
    }
  }

  /* Her hooks have it: she swings round it to where they hold. */
  private draw(s: Hull, dt: number): void {
    const { by: g, from, clamp: at } = this
    const goal = { way: Math.atan2(at.y, at.x), far: Math.hypot(at.x, at.y) }
    const round = turnTo(from.way, goal.way)
    this.drawn = Math.min(1, this.drawn + dt / (CATCH.overS + CATCH.roundS * Math.abs(round)))
    const f = smooth(0, 1, this.drawn)
    const way = from.way + round * f
    g.turn = from.turn * (1 - f)
    const clear = g.line.reach(way - g.turn) / OWN + KNOCK.half
    const far = f >= 1 ? goal.far : Math.max(mix(from.far, goal.far, f), clear)
    s.x = g.x + Math.cos(way) * far
    s.y = g.y + Math.sin(way) * far
    s.vx = g.vx
    s.vy = g.vy
    s.heading = from.heading + turnTo(from.heading, -Math.PI / 2) * f
    s.turn = 0
    this.off = 0
    this.kin.step(1, dt)
    this.soft.put(mix(from.near, 1, f))
    this.frame.put(mix(from.frame, 1, f))
    for (const k of this.family) {
      k.turn += k === g ? 0 : k.spin * dt
    }
    if (f >= 1) {
      this.state = 'held'
    }
  }

  /* The hooks let go. */
  loose(): void {
    this.state = 'free'
    this.left = true
  }

  bend(view: View, w: number, h: number): void {
    this.kept = smooth(OUTWARD, 1, view.out)
    const kin = clamp(this.kin.x) * this.kept
    if (kin > 0.001) {
      const z = Math.exp(mix(Math.log(view.zoom), Math.log(Math.max(view.zoom, KIN.zoom)), kin))
      view.x = this.ship.x + ((view.x - this.ship.x) * view.zoom) / z
      view.y = this.ship.y + ((view.y - this.ship.y) * view.zoom) / z
      view.zoom = z
    }
    const k = this.near
    if (k <= 0.0005) {
      return
    }
    const { by, ship } = this
    const f = clamp(this.frame.x)
    const z = Math.exp(mix(Math.log(view.zoom), Math.log(OWN), k))
    const freeX = mix(by.x, ship.x, FREE.ship)
    const freeY = mix(by.y, ship.y, FREE.ship)
    view.x = mix(view.x, mix(freeX, by.x + (w / 2 - Math.round(w / 2)) / z, f), k)
    view.y = mix(view.y, mix(freeY, by.y + (h / 2 - Math.round(h / 2) - UNDER) / z, f), k)
    view.zoom = z
  }

  size(zoom: number): number {
    return zoom / OWN
  }

  middle(): { x: number; y: number } {
    return this.by
  }

  /* A click on a rock brings her to its side, on whichever side she comes. */
  aimed(x: number, y: number, zoom: number): { x: number; y: number } | null {
    const { g, d } = this.nearest(x, y)
    const mouth = this.mouths.get(g)
    if (this.state !== 'free' || mouth === undefined || d > 1 + 7 / zoom) {
      return null
    }
    this.left &&= g !== this.by
    return mouth
  }
}
