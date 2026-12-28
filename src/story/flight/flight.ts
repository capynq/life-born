import { clamp, mix, smooth, turnTo } from '../base/math'
import { moored, nearestOf, scaleOf } from '../system/anchor'
import { moveRocks } from '../system/rocks'
import { moveWorlds, rocksOf, type Rock, type StorySystem, type World } from '../system/storySystem'
import { Camera } from '../view/camera'
import { FarLights } from '../view/farLights'
import { Lens } from '../view/lens'
import { Whole } from '../view/whole'
import { HER } from '../view/whole.constants'
import { Lies } from './first/lies'
import { Meeting } from './meeting/meeting'
import { LIFT } from './meeting/meeting.constants'
import { Needs } from './needs'
import { Pilot, type Hands } from './pilot'
import { Ship } from './ship'
import { BESIDE, HIGH, LENGTH, REACH, SIP, THRIFT } from './ship.constants'
import { Trail } from '../trail/trail'
import { Wake } from '../trail/wake'

/* Where she comes to rest beside the first world, in space's measure, and how she lies there. */
const BERTH = { x: -215, y: 105, heading: -0.9 }

/* Where she is and how she goes, as a save keeps it: against the world she is beside, for the worlds go on. */
export interface FlightState {
  /* The ship's own time since she came to this star. */
  t: number
  /* That world by its planet's slot and which moon of it, -1 for the planet itself. */
  by: { slot: number; moon: number } | null
  x: number
  y: number
  vx: number
  vy: number
  heading: number
}

/* One ship in one system, stepped and never painted here. */
export class Flight {
  /* The ship's own time, by which the worlds go round. */
  t = 0
  readonly ship = new Ship()
  readonly camera = new Camera()
  readonly lens: Lens
  readonly whole: Whole
  readonly trail = new Trail()
  /* What it does to her when a world and she come together. */
  readonly meeting: Meeting
  readonly rocks: Rock[]
  readonly far: FarLights
  readonly pilot: Pilot
  /* How hard she is pushed sideways to the picture: the liquid in the tank leans by it. */
  shove = 0
  private readonly wake = new Wake(this.trail)
  private readonly lies = new Lies()

  constructor(readonly system: StorySystem, readonly needs = new Needs()) {
    this.rocks = rocksOf(system)
    this.meeting = new Meeting(needs, this.trail)
    this.lens = new Lens(system)
    this.whole = new Whole(system)
    this.far = new FarLights(system)
    this.pilot = new Pilot(system, this.far)
    moveWorlds(system, this.t)
  }

  /* Where she and that world are in the picture. */
  seen(w: World): { ship: { x: number; y: number; heading: number; len: number }; world: { x: number; y: number; r: number } } {
    const { lens, ship, size } = this
    return {
      ship: { x: lens.px, y: lens.py, heading: ship.heading, len: size },
      world: { x: lens.x(w.x), y: lens.y(w.y), r: w.r * lens.z },
    }
  }

  /* At rest beside a world. */
  berth(world: World, w: number, h: number): void {
    const s = this.ship
    const out = Math.max(1, world.r / 54)
    s.x = world.x + BERTH.x * out
    s.y = world.y + BERTH.y * out
    s.vx = world.vx
    s.vy = world.vy
    s.heading = BERTH.heading
    this.settle(w, h)
  }

  /* Out of the bang: some way off the first world, her nose on it. */
  begin(world: World, w: number, h: number): void {
    this.lies.begin(this.system, world, this.ship)
    this.settle(w, h)
  }

  get state(): FlightState {
    const { ship: s, t } = this
    const by = s.field.world
    const from = by ?? { x: 0, y: 0, vx: 0, vy: 0 }
    return { t, by: by === null ? null : { slot: this.system.facts.planets[by.planet].slot, moon: by.moon }, x: s.x - from.x, y: s.y - from.y, vx: s.vx - from.vx, vy: s.vy - from.vy, heading: s.heading }
  }

  /* She goes on from there. False when the world she was beside is no more, and nothing was done. */
  restore(kept: FlightState, w: number, h: number): boolean {
    const { by } = kept
    const { worlds, facts } = this.system
    this.t = kept.t
    moveWorlds(this.system, this.t)
    const from = by === null ? { x: 0, y: 0, vx: 0, vy: 0 } : worlds.find((one) => facts.planets[one.planet].slot === by.slot && one.moon === by.moon)
    if (from === undefined) {
      return false
    }
    const s = this.ship
    s.x = from.x + kept.x
    s.y = from.y + kept.y
    s.vx = from.vx + kept.vx
    s.vy = from.vy + kept.vy
    s.heading = kept.heading
    this.settle(w, h)
    return true
  }

  private settle(w: number, h: number): void {
    this.both()
    this.ship.feel(this.system)
    this.camera.settle(this.ship, w, h)
    this.bend(w, h)
    this.lens.set(this.camera, w, h, this.ship.x, this.ship.y)
  }

  step(dt: number, input: Hands, w: number, h: number): void {
    const { ship: s, needs: n } = this
    const wish = this.pilot.step(dt, s, n, input, this.lens)
    if (this.pilot.markAge === 0 && this.pilot.mark !== null) {
      this.whole.home()
    }
    this.t += dt
    moveWorlds(this.system, this.t)
    const was = s.vx
    s.step(this.system, dt, wish)
    this.lies.step(dt, s, wish, input.cold === true)
    for (const a of this.system.anchors) {
      a.hold(s, dt)
    }
    this.meeting.step(dt, s, { held: moored(this.system.anchors), led: this.pilot.goal !== null, idle: this.pilot.goal === null && wish.px === 0 && wish.py === 0 && !wish.drift })
    this.shove = (s.vx - was) / dt / 230
    this.live(dt)
    moveRocks(this.rocks, this.t, dt, s, REACH, this.hit)
    this.trail.step(dt)
    this.view(dt, w, h)
  }

  view(dt: number, w: number, h: number): void {
    const { camera, ship, whole, lens } = this
    this.both()
    camera.step(ship, dt, w, h)
    whole.step(dt)
    whole.aim(camera, w, h, ship)
    this.bend(w, h)
    lens.set(camera, w, h, ship.x, ship.y)
    whole.place(lens, camera, ship)
    if (whole.cut === null) {
      const { x, y } = this.meeting.shake
      lens.slide(x, y)
    }
    this.far.place(this.lens, this.system.sunR)
  }

  /* Until he first stood on a ground she keeps by where he is to go, and the view takes it in, unless he draws that himself. */
  private both(): void {
    this.ship.mate = this.pilot.guide?.first ?? null
    this.camera.both = this.whole.drawn ? null : this.ship.mate
  }

  /* Hanging over a place of a world, at rest beside it. */
  put(w: World, over: { u: number; v: number }, heading: number): void {
    const s = this.ship
    this.lies.end()
    Object.assign(s, { x: w.x + over.u * w.r, y: w.y + over.v * w.r, vx: w.vx, vy: w.vy, heading, turn: 0 })
    s.main.put(0)
    s.boost.put(0)
  }

  /* While she comes down only what she left behind goes on, and passes. */
  fade(dt: number): void {
    this.trail.step(dt)
    this.pilot.fade(dt)
  }

  /* Looked at as she hangs now, with nothing moved on: after a landing, or in a window of another size. */
  look(w: number, h: number): void {
    this.ship.feel(this.system)
    this.view(0, w, h)
  }

  private bend(w: number, h: number): void {
    for (const a of this.system.anchors) {
      a.bend(this.camera, w, h)
    }
  }

  /* Her length in cells: a little less from afar, a little more close by; with the whole system in the picture she is a small mark in it. */
  get size(): number {
    const { all } = this.lens
    return all === 0 ? this.own : Math.exp(mix(Math.log(this.own), Math.log(HER), smooth(0, 1, all)))
  }

  /* The same as her own view has it. */
  private get own(): number {
    const k = this.lens.h / HIGH
    const z = this.camera.zoom / k
    const own = k * Math.max(z < 0.5 ? 11.5 : 0, LENGTH * Math.pow(z, z > 1 ? 0.12 : 0.4))
    const lifted = 1 + LIFT.more * this.meeting.lift
    const { anchors } = this.system
    const near = nearestOf(anchors)
    return near > 0 ? Math.exp(mix(Math.log(own * lifted), Math.log(BESIDE * scaleOf(anchors)), near)) : own * lifted
  }

  /* What she uses, what space gives her and what it takes. */
  private live(dt: number): void {
    const { ship: s, needs: n } = this
    const f = s.field
    const gas = f.over ? (f.world?.gas ?? 0) : 0
    const sip = gas > 0 ? gas * (SIP.still + SIP.going * clamp(s.speed / SIP.pace)) : f.heat > SIP.hot ? SIP.sun * f.heat : 0
    n.step(dt, s.main.x * (1 + 1.5 * s.boost.x) * THRIFT.burn, f.near, THRIFT.breath)
    n.drink(dt, sip)
    if (f.heat > 0.5) {
      const burnt = (f.heat - 0.5) * 0.12 * dt
      n.harm('engine', burnt)
      n.harm('window', burnt * 0.8)
    }
    this.wake.step(dt, s, n, this.own / this.camera.zoom / LENGTH, sip)
  }

  private readonly hit = (k: Rock, force: number): void => {
    if (moored(this.system.anchors)) {
      return
    }
    const s = this.ship
    const heavy = clamp((k.size - 2) / 14)
    const dx = k.x - s.x
    const dy = k.y - s.y
    const d = Math.hypot(dx, dy) || 1
    s.vx -= (dx / d) * force * heavy * 0.7
    s.vy -= (dy / d) * force * heavy * 0.7
    if (force <= 18) {
      return
    }
    const at = turnTo(s.heading, Math.atan2(dy, dx))
    this.needs.blow(at, Math.min(0.34, (force * heavy) / 330 + 0.012))
    s.turn -= Math.sign(at) * Math.min(3, (force * heavy) / 40)
    this.trail.scatter(k.x, k.y, k.vx * 0.5, k.vy * 0.5, Math.min(9, Math.floor(force / 14)))
  }
}
