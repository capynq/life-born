import { clamp, mix, smooth, turnTo } from '../base/math'
import type { Dissolve } from '../base/dissolve'
import type { Screen } from '../base/screen'
import type { Needs } from '../flight/needs'
import { paintPointer } from '../paint/pointer'
import type { Input } from '../flight/input'
import { newPose, paintFlames, ShipPaint, type Pose } from '../paint/shipPaint'
import { newWear, readWear } from '../paint/shipWear'
import type { FlightScene } from '../play/flightScene'
import { SKY } from '../play/play.constants'
import type { Scene } from '../play/scene'
import { GROUND_GAS, PLACE } from '../map/map.constants'
import type { Light } from '../map/stars/reach'
import type { Universe } from '../sky/universe'
import { acrossOf, downOf, type SkyView } from '../sky/view'
import { paintGather } from './gather'
import { LANE, LEAP, PARTS } from './jump.constants'
import { Passing, rushOf } from './passing'
import { paceFor, turnsFor } from './price'
import { paintNewSun, paintOldSun } from './twoSuns'

export interface LeapPorts {
  /* The star she leaves: only her window and her dashboard are still of use. */
  scene: FlightScene
  universe: Universe
  needs: Needs
  input: Input
  calm: boolean
  /* For calm eyes: her last picture, which goes over into the new star's. */
  fade: Dissolve
  /* Her own star, the one she goes to, and all that shines round her. */
  home: Light
  to: Light
  lights: readonly Light[]
  years: number
  /* The years outside are over. */
  over(): boolean
  done(view: SkyView, ship: Pose): void
}

const during = ([from, to]: readonly [number, number], share: number): number => smooth(from, to, share)

/* From one star to the other through what truly lies between. The way is as long as the picture; the years outside go by meanwhile, and she does not come out before they are over. For calm eyes nothing moves: she stays where she lay on the map until then. */
export class Leap implements Scene {
  readonly pose = newPose()
  readonly view: SkyView
  private t = 0
  private clock = 0
  private readonly way: number
  private readonly lasts: number
  private readonly cruise: number
  private readonly turned: number
  private readonly passing: Passing
  /* Where her star stands in the box. */
  private readonly startU: number
  private readonly startV: number
  private readonly ship = new ShipPaint()
  private readonly wear = newWear()

  constructor(private readonly ports: LeapPorts, private readonly from: SkyView, private readonly was: Pose) {
    const { to, calm, needs } = ports
    this.view = { ...from }
    this.way = Math.atan2(to.dv, to.du)
    this.lasts = calm ? LEAP.calmS : LEAP.lastsS
    this.cruise = clamp(LEAP.cells / Math.max(1e-6, Math.hypot(to.du, to.dv)), LEAP.least, LEAP.most)
    this.turned = needs.clock
    this.passing = new Passing(ports.lights, to, this.way, to.units)
    const { matter } = ports.universe
    const star = Math.max(0, matter.of(ports.home.id))
    this.startU = matter.u(star)
    this.startV = matter.v(star)
    Object.assign(this.pose, was)
  }

  /* How far along it is, 0 to 1. */
  get share(): number {
    return clamp(this.t / this.lasts)
  }

  /* The share of the way that lies behind her. */
  get gone(): number {
    return smooth(LEAP.starts, LEAP.ends, this.share)
  }

  /* How fast she goes, 0 to 1. */
  private get pace(): number {
    const e = this.share
    return this.ports.calm ? 0 : during(PARTS.quick, e) * (1 - during(PARTS.slows, e))
  }

  step(dt: number): void {
    const { ports, lasts } = this
    const { needs, scene, years, calm } = ports
    this.clock += dt
    const waits = lasts * LEAP.waits
    this.t = this.t < waits || ports.over() ? this.t + dt : waits
    needs.pace = paceFor(years)
    needs.clock = this.turned + turnsFor(years, calm) * during(PARTS.clock, this.share)
    scene.dash.step(dt, 0)
    if (this.t >= lasts) {
      this.look(this.size)
      ports.done(this.view, { ...this.pose })
    }
  }

  private size = { w: 720, h: 450 }

  fit(s: Screen): void {
    this.size = { w: s.w, h: s.h }
    this.ports.scene.fit(s)
  }

  /* She goes to the middle, the view closes in on the stars and opens again; the sky lies where her place on the way has it. */
  private look({ w, h }: { w: number; h: number }): void {
    const { pose, was, from, view, way, share: e } = this
    const { to, calm } = this.ports
    if (calm) {
      return
    }
    const settle = during(PARTS.settles, e)
    pose.x = mix(was.x, w / 2, settle)
    pose.y = mix(was.y, h * PLACE.down, settle)
    pose.len = mix(was.len, LEAP.length, settle)
    pose.heading = was.heading + turnTo(was.heading, way) * settle
    pose.main = 1
    pose.boost = this.pace
    const up = during(PARTS.closes, e) * (1 - during(PARTS.opens, e))
    const own = from.box * Math.pow(SKY.box / from.box, smooth(0, 1, e))
    view.box = own * Math.pow(Math.max(1, this.cruise / own), up)
    /* At first the sky lies as it lay on the map; at the end her new star stands a little before her. */
    const endU = this.startU + to.du - (Math.cos(way) * LEAP.before) / SKY.box
    const endV = this.startV + to.dv - (Math.sin(way) * LEAP.before) / SKY.box
    const shipU = from.u + (was.x - w / 2) / from.box
    const shipV = from.v + (was.y - h / 2) / from.box
    view.u = mix(shipU, endU, this.gone) - (pose.x - w / 2) / view.box
    view.v = mix(shipV, endV, this.gone) - (pose.y - h / 2) / view.box
  }

  /* How far the picture is the leap's own; before and after it is the map's sky, and for calm eyes it stays that. */
  private get rush(): number {
    return this.ports.calm ? 0 : during(PARTS.parts, this.share) * (1 - during(PARTS.rests, this.share))
  }

  private get bright(): number {
    const { share: e } = this
    if (this.ports.calm) {
      return GROUND_GAS
    }
    return e < 0.5 ? mix(GROUND_GAS, LEAP.gas, smooth(0, LEAP.dark, e)) : mix(LEAP.gas, 1, smooth(1 - LEAP.dark, 1, e))
  }

  /* Where the sky has a star of the map. */
  private on(s: Screen, { du, dv }: Light): { x: number; y: number } {
    return { x: s.w / 2 + acrossOf(this.view, this.startU + du), y: s.h / 2 + downOf(this.view, this.startV + dv) }
  }

  paint(s: Screen, nowS: number): void {
    const { universe, scene, needs, input, calm, fade } = this.ports
    const { pose, view, way, clock, rush } = this
    this.look(s)
    const wide = mix(LANE.from, LANE.to, smooth(0, 1, rush))
    const there = calm ? 0 : during(PARTS.stars, this.share)
    universe.clouds(s, view, this.bright, { x: pose.x, y: pose.y, way, wide, open: rush }, there)
    universe.stars.paint(s, universe.matter, view, nowS, -1, there)
    this.space(s, rush)
    paintGather(s, pose.x, pose.y, 1 - during(PARTS.gathered, this.share), clock, true)
    readWear(this.wear, needs)
    paintFlames(s, pose, this.wear, clock)
    this.ship.paint(s, pose, this.wear, clock)
    if (calm) {
      fade.take(s)
    }
    if (input.seen) {
      paintPointer(s, input.mx, input.my, input.held)
    }
    scene.inside(s)
  }

  /* The stars beside her way and the two suns at its ends. */
  private space(s: Screen, rush: number): void {
    const { pose, way, gone, pace, passing, share } = this
    const { to, home } = this.ports
    const how = rushOf(pose.x, pose.y, way, s.w, s.h)
    passing.paint(s, { rush, gone, pace, how, on: (star) => this.on(s, star) })
    const c = Math.cos(way)
    const n = Math.sin(way)
    const old = this.on(s, home)
    const coming = this.on(s, to)
    paintOldSun(s, mix(old.x, pose.x - c * how.behind, rush), mix(old.y, pose.y - n * how.behind, rush), home, gone, pace)
    paintNewSun(s, mix(coming.x, pose.x + c * how.ahead, rush), mix(coming.y, pose.y + n * how.ahead, rush), to, { gone, pace, share })
  }
}
