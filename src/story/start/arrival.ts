import { coldHands } from '../adrift/coldHands'
import { clamp, mix, smooth, turnOn } from '../base/math'
import type { Dissolve } from '../base/dissolve'
import type { Screen } from '../base/screen'
import type { Input } from '../flight/input'
import { RESTING } from '../flight/pilot'
import type { Backdrop } from '../play/backdrop'
import type { FlightScene } from '../play/flightScene'
import { SKY } from '../play/play.constants'
import type { Place } from '../hints/cue'
import type { Scene } from '../play/scene'
import type { Universe } from '../sky/universe'
import { half, type SkyView } from '../sky/view'
import type { Coming } from '../jump/coming'
import type { Pose } from '../paint/shipPaint'
import type { Castaway } from './castaway'
import { ARRIVE, CALM_S, FINDS, THROWN } from './start.constants'
import { KEYS } from '../flight/keys.constants'

export interface ArrivalPorts {
  flight: FlightScene
  universe: Universe
  backdrop: Backdrop
  input: Input
  starId: number
  /* Where her star stands in the box. */
  star: { u: number; v: number }
  calm: boolean
  /* Seconds; 0 when only her worlds are others and she stays where she is. */
  lastsS: number
  /* She comes with her engine out, and nothing she does moves her yet but to turn her. */
  castaway?: Castaway
  /* She comes from another star, at her dashboard all the while: what the leap has left about her. */
  coming?: Coming
  /* For calm eyes: the picture this one comes out of. */
  fade?: Dissolve
  done: () => void
}

/* The way down to her star: the view falls toward it, it opens into a sun with its worlds, and she comes to rest beside one of them. The ship flies all the while, only the picture is bent. */
export class Arrival implements Scene {
  private t = 0
  /* The page's own clock: stars know by it when they were born. */
  private at = 0
  private readonly view: SkyView
  private readonly from: SkyView
  private readonly wasShip: Pose
  private readonly lasts: number
  /* How far he has turned her meanwhile. */
  private sway = 0
  /* The turn from where she pointed to where the flight has her. */
  private turned = 0

  constructor(private readonly ports: ArrivalPorts, from: SkyView, ship: Pose) {
    this.from = { u: from.u, v: from.v, box: from.box }
    this.view = { ...this.from }
    this.wasShip = { ...ship }
    this.lasts = ports.lastsS === 0 ? 0.001 : ports.calm ? CALM_S : ports.lastsS
    ports.flight.hands = RESTING
    ports.flight.share = ports.coming === undefined ? 0 : 1
    ports.flight.sky = (s) => {
      ports.universe.paint(s, this.view, this.at, this.bright)
      ports.coming?.under(s, ports.flight.pose)
    }
  }

  /* The first picture may come before the first step: it is far off from the beginning. */
  fit(s: Screen): void {
    this.ports.flight.fit(s)
    if (this.t === 0) {
      this.step(ARRIVE.firstS)
    }
  }

  get place(): Place {
    return this.ports.castaway === undefined ? 'none' : 'drift'
  }

  /* How far along it is, 0 to 1. */
  get share(): number {
    return clamp(this.t / this.lasts)
  }

  /* How far her nose has come onto the ringed world. */
  private get finds(): number {
    return smooth(FINDS.from, FINDS.to, this.share)
  }

  private get bright(): number {
    return mix(1, SKY.bright, smooth(0.35, 1, this.share))
  }

  step(dt: number): void {
    const { flight: scene, input, calm } = this.ports
    this.t += dt
    const e = this.share
    const fall = calm ? 1 : smooth(0, 1, e)
    scene.flight.camera.far = Math.pow(ARRIVE.small, Math.pow(1 - fall, 1.25))
    scene.share = this.ports.coming === undefined ? smooth(ARRIVE.sill, 1, e) : 1
    this.ports.coming?.step(dt)
    this.drift(dt)
    const { castaway } = this.ports
    if (scene.hands === RESTING && e >= (castaway === undefined ? ARRIVE.handsFrom : FINDS.to)) {
      input.forget()
      scene.hands = castaway === undefined ? input : coldHands(input)
    }
    scene.step(dt)
  }

  /* The engine is dry, and the keys turn her as they did when she drifted, until she finds her world. */
  private drift(dt: number): void {
    const { castaway, input, flight } = this.ports
    if (castaway === undefined) {
      return
    }
    if (this.finds === 0) {
      this.sway += (input.down(...KEYS.right) - input.down(...KEYS.left)) * THROWN.turn * dt
    }
    castaway.spark.step(dt, input.down(...KEYS.ahead) + input.down(...KEYS.shift) > 0, flight.pose)
  }

  paint(s: Screen, nowS: number): void {
    const { flight: scene, calm, castaway, coming, fade } = this.ports
    const e = this.share
    this.at = nowS
    scene.stand()
    this.look(s, calm ? 1 : smooth(0, 1, e))
    this.carry(scene.pose, calm ? 1 : smooth(0, ARRIVE.aside, e))
    coming?.her(scene.pose)
    scene.outside(s, nowS)
    castaway?.spark.paint(s, scene.pose)
    coming?.over(s, scene.pose)
    fade?.over(s, 1 - smooth(0, 1, e))
    scene.inside(s)
    if (e >= 1) {
      this.end(s)
    }
  }

  /* The star slides from where the sky has it to where the flight has it, and the sky goes with it. */
  private look(s: Screen, f: number): void {
    const { star, flight: scene } = this.ports
    const { lens, far, system } = scene.flight
    const { from, view } = this
    const back = 1 - f
    const wasX = s.w / 2 + half(star.u - from.u) * from.box
    const wasY = s.h / 2 + half(star.v - from.v) * from.box
    lens.slide(Math.round((wasX - lens.x(0)) * back), Math.round((wasY - lens.y(0)) * back))
    far.place(lens, system.sunR)
    view.box = from.box * Math.pow(SKY.box / from.box, f)
    /* The system opens before a sky that hardly moves any more. */
    const slide = mix(1, SKY.slide, smooth(0, 0.8, f)) / view.box
    view.u = star.u - (lens.x(0) - s.w / 2) * slide
    view.v = star.v - (lens.y(0) - s.h / 2) * slide
  }

  private carry(p: Pose, f: number): void {
    const { wasShip: was } = this
    p.x = mix(was.x, p.x, f)
    p.y = mix(was.y, p.y, f)
    const { castaway, calm } = this.ports
    const own = was.heading + this.sway
    const turns = castaway === undefined ? f : calm ? 1 : this.finds
    /* The shorter way round, whatever he turned before. */
    this.turned = turnOn(turns === 0 ? 0 : this.turned, own, p.heading)
    p.heading = own + this.turned * turns
    p.len = mix(was.len, p.len, f)
  }

  /* The sky she has now is kept as one picture, and made again only when the page has another size. */
  private end(s: Screen): void {
    const { flight: scene, backdrop, universe, starId, done } = this.ports
    const { ship, camera } = scene.flight
    const x = ship.x
    const y = ship.y
    camera.far = 1
    scene.share = 1
    const compose = (at: Screen): void => backdrop.compose(universe, this.view, at, starId, this.at)
    let { w, h } = s
    compose(s)
    scene.sky = (at) => {
      if (at.w !== w || at.h !== h) {
        w = at.w
        h = at.h
        compose(at)
      }
      backdrop.paint(at, ship.x - x, ship.y - y)
    }
    const at = this.at
    scene.wide = (sheet, under) => {
      const { u, v, box } = backdrop.seen
      universe.paint(sheet, { u, v: v + under / box, box }, at, SKY.bright, starId)
    }
    done()
  }
}
