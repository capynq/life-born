import { clamp, mix, smooth } from '../base/math'
import type { Dissolve } from '../base/dissolve'
import type { Screen } from '../base/screen'
import type { Needs } from '../flight/needs'
import { paintPointer } from '../paint/pointer'
import type { Input } from '../flight/input'
import { newPose, paintFlames, ShipPaint, WHOLE, type Pose } from '../paint/shipPaint'
import { newWear, readWear } from '../paint/shipWear'
import type { FlightScene } from '../play/flightScene'
import { SKY } from '../play/play.constants'
import type { Scene } from '../play/scene'
import { GROUND_GAS, PLACE } from '../map/map.constants'
import type { Light } from '../map/stars/reach'
import { inkOf } from '../map/suns'
import type { Universe } from '../sky/universe'
import { acrossOf, downOf, type SkyView } from '../sky/view'
import { Coming } from './coming'
import { LANE, LEAD, LEAP, PARTS } from './jump.constants'
import type { JumpLook, JumpMoment, Leaving, UnderWay } from './look/jumpLook'
import { Passing, rushOf } from './way/passing'
import { paceFor, turnsFor } from './price'
import { goneAt, paceAt, runsAt } from './way/track'
import { paintNewSun, paintOldSun } from './way/twoSuns'

export interface LeapPorts {
  /* The star she leaves: only her window and her dashboard are still of use. */
  scene: FlightScene
  universe: Universe
  needs: Needs
  input: Input
  calm: boolean
  look: JumpLook
  /* How it stood on the map when she was full. */
  leaving: Leaving
  /* For calm eyes: her last picture, which goes over into the new star's. */
  fade: Dissolve
  /* Her own star, the one she goes to, and all that shines round her. */
  home: Light
  to: Light
  lights: readonly Light[]
  years: number
  /* The years outside are over. */
  over(): boolean
  done(view: SkyView, ship: Pose, coming: Coming): void
}

interface Cell {
  x: number
  y: number
}

/* From one star to the other through what truly lies between: the view comes after her, and she comes out by the new star. The way is as long as the picture; the years outside go by meanwhile, and she does not come out before they are over. For calm eyes nothing moves: she stays where she lay on the map until then. */
export class Leap implements Scene {
  readonly pose = newPose()
  readonly view: SkyView
  private t = 0
  /* How many more ways have gone by her while the years outside kept her. */
  private more = 0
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
  private readonly leaving: Leaving
  private readonly between: UnderWay
  private readonly coming: Coming
  private size = { w: 720, h: 450 }

  constructor(private readonly ports: LeapPorts, private readonly from: SkyView, private readonly was: Pose) {
    const { home, to, calm, needs, look, leaving } = ports
    this.view = { ...from }
    this.way = Math.atan2(to.dv, to.du)
    this.lasts = calm ? LEAP.calmS : LEAP.lastsS
    this.cruise = clamp(LEAP.cells / Math.max(1e-6, Math.hypot(to.du, to.dv)), LEAP.least, LEAP.most)
    this.turned = needs.clock
    this.passing = new Passing(ports.lights, to, this.way, to.units)
    const { matter } = ports.universe
    const star = Math.max(0, matter.of(home.id))
    this.startU = matter.u(star)
    this.startV = matter.v(star)
    this.leaving = leaving
    const moment: JumpMoment = { x: was.x, y: was.y, way: this.way, len: LEAP.length, t: 0, clock: leaving.clock, ink: inkOf(home), seed: leaving.seed }
    this.between = { ...moment, pace: 0 }
    this.coming = new Coming(look, { ...moment, ink: inkOf(to), t: -LEAP.outS })
    Object.assign(this.pose, was)
  }

  /* How far along it is, 0 to 1. */
  get share(): number {
    return clamp(this.t / this.lasts)
  }

  private during([from, to]: readonly [number, number]): number {
    return smooth(from, to, this.t)
  }

  /* The share of the time she is under way. */
  private get along(): number {
    return this.t / LEAP.outS
  }

  /* The share of the way that lies behind her. */
  get gone(): number {
    return goneAt(this.along)
  }

  step(dt: number): void {
    const { ports, lasts, leaving, between, coming } = this
    const { needs, scene, input, years, calm } = ports
    const was = this.t
    const next = was + dt
    const held = lasts * LEAP.waits
    this.t = next <= held || ports.over() ? next : Math.max(was, held)
    this.more += (runsAt(this.along) * (next - this.t)) / LEAP.outS
    needs.pace = paceFor(years)
    needs.clock = this.turned + turnsFor(years, calm) * smooth(PARTS.clock[0], PARTS.clock[1], this.share * LEAP.lastsS)
    const { dash } = scene
    dash.step(dt, 0)
    dash.chart.open = false
    dash.chart.step(dt, input, false)
    leaving.t = this.t
    leaving.clock += dt
    between.t = this.t
    between.clock += dt
    between.pace = calm ? 0 : paceAt(this.along)
    coming.step(this.t - was)
    if (this.t >= lasts) {
      this.look(this.size)
      ports.done(this.view, { ...this.pose }, coming)
    }
  }

  fit(s: Screen): void {
    this.size = { w: s.w, h: s.h }
    this.ports.scene.fit(s)
  }

  /* How far she is before the middle of the view, along her way. */
  private get lead(): number {
    const { t } = this
    const after = t - LEAP.outS
    if (after >= 0) {
      return LEAD.glides * (1 - Math.exp(-after * LEAD.slows)) - LEAD.behind
    }
    const runs = LEAD.first * Math.exp(-t * LEAD.catches) + LEAD.pace * this.between.pace
    return mix(runs, -LEAD.behind, this.during(PARTS.rests))
  }

  /* The sky lies as it lay on the map; the view comes after her, closes in on the stars and opens again where her new star stands before her. */
  private look({ w, h }: { w: number; h: number }): void {
    const { pose, was, from, view, way, leaving, between, coming, t } = this
    const { to, calm, look } = this.ports
    if (calm) {
      return
    }
    const settle = this.during(PARTS.settles)
    const midX = mix(was.x, w / 2, settle)
    const midY = mix(was.y, h * PLACE.down, settle)
    const c = Math.cos(way)
    const n = Math.sin(way)
    const own = from.box * Math.pow(SKY.box / from.box, smooth(0, LEAP.outS, t))
    const up = this.during(PARTS.closes) * (1 - this.during(PARTS.opens))
    view.box = own * Math.pow(Math.max(1, this.cruise / own), up)
    const endU = this.startU + to.du - (c * LEAP.before) / SKY.box
    const endV = this.startV + to.dv - (n * LEAP.before) / SKY.box
    /* Where she stood beside her star. */
    const placeU = from.u + (was.x - w / 2) / from.box
    const placeV = from.v + (was.y - h / 2) / from.box
    view.u = mix(placeU, endU, this.gone) - (midX - w / 2) / view.box
    view.v = mix(placeV, endV, this.gone) - (midY - h / 2) / view.box
    const { lead } = this
    Object.assign(pose, was, { x: midX + c * lead, y: midY + n * lead, len: mix(was.len, LEAP.length, this.during(PARTS.grows)), heading: way }, WHOLE)
    pose.main = this.during(PARTS.fires) * (1 - this.during(PARTS.cools))
    pose.boost = between.pace
    Object.assign(leaving, this.on({ w, h }, placeU, placeV))
    Object.assign(coming.at, { x: midX - c * LEAD.behind, y: midY - n * LEAD.behind })
    if (t < LEAP.opensS) {
      look.underWay.her(pose, between)
    } else {
      coming.her(pose)
    }
    Object.assign(between, { x: pose.x, y: pose.y })
  }

  /* How far the picture is the leap's own; before and after it is the map's sky, and for calm eyes it stays that. */
  private get rush(): number {
    return this.ports.calm ? 0 : this.during(PARTS.parts) * (1 - this.during(PARTS.rests))
  }

  private get bright(): number {
    const { share: e } = this
    if (this.ports.calm) {
      return GROUND_GAS
    }
    return e < 0.5 ? mix(GROUND_GAS, LEAP.gas, smooth(0, LEAP.dark, e)) : mix(LEAP.gas, 1, smooth(1 - LEAP.dark, 1, e))
  }

  /* Where the sky has a place of the box. */
  private on({ w, h }: { w: number; h: number }, u: number, v: number): Cell {
    return { x: w / 2 + acrossOf(this.view, u), y: h / 2 + downOf(this.view, v) }
  }

  paint(s: Screen, nowS: number): void {
    const { universe, scene, needs, input, calm, fade } = this.ports
    const { pose, view, way, rush } = this
    this.look(s)
    const wide = mix(LANE.from, LANE.to, smooth(0, 1, rush))
    const there = calm ? 0 : this.during(PARTS.stars)
    universe.clouds(s, view, this.bright, { x: pose.x, y: pose.y, way, wide, open: rush }, there)
    universe.stars.paint(s, universe.matter, view, nowS, -1, there)
    this.space(s, rush)
    this.looks('under', s)
    readWear(this.wear, needs)
    paintFlames(s, pose, this.wear, this.leaving.clock)
    this.ship.paint(s, pose, this.wear, this.leaving.clock)
    this.looks('over', s)
    if (calm) {
      fade.take(s)
    }
    if (input.seen) {
      paintPointer(s, input.mx, input.my, input.held, input.shows)
    }
    scene.inside(s)
  }

  /* What her heart makes of it: where she left it goes on for a while when she is long under way, and where she comes out it begins before she is there. */
  private looks(when: 'under' | 'over', s: Screen): void {
    const { pose, leaving, between, coming, t } = this
    const { look, calm } = this.ports
    if (calm) {
      look.underWay[when](s, between, pose)
      return
    }
    if (t < LEAP.trailsS) {
      look.leaving[when](s, leaving, pose)
    }
    if (t < LEAP.opensS) {
      look.underWay[when](s, between, pose)
    } else {
      coming[when](s, pose)
    }
  }

  /* The stars beside her way and the two suns at its ends. */
  private space(s: Screen, rush: number): void {
    const { way, gone, more, passing, startU, startV } = this
    const { pace } = this.between
    const { to, home } = this.ports
    const mid = { x: s.w / 2, y: s.h * PLACE.down }
    const how = rushOf(mid.x, mid.y, way, s.w, s.h)
    passing.paint(s, { rush, gone, pace, more, how, on: (star) => this.on(s, startU + star.du, startV + star.dv) })
    const c = Math.cos(way)
    const n = Math.sin(way)
    const old = this.on(s, startU, startV)
    const coming = this.on(s, startU + to.du, startV + to.dv)
    paintOldSun(s, mix(old.x, mid.x - c * how.behind, rush), mix(old.y, mid.y - n * how.behind, rush), home, gone, pace)
    paintNewSun(s, mix(coming.x, mid.x + c * how.ahead, rush), mix(coming.y, mid.y + n * how.ahead, rush), to, { gone, pace, share: this.t / LEAP.outS })
  }
}
