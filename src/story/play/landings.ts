import type { Flight } from '../flight/flight'
import type { GlobeClient } from '../globes/globeClient'
import { rigPrepsOf } from '../globes/rigPreps'
import { oldWorldOf } from '../glint/oldWorld'
import { GROWTHS } from '../grow/grow.constants'
import { canLand } from '../land/ground/groundWorld'
import type { Input } from '../flight/input'
import { RESTING } from '../flight/pilot'
import type { Act, Cue, Place } from '../hints/cue'
import { GroundCues } from '../hints/groundCues'
import { SkyCues } from '../hints/skyCues'
import { LandScene } from '../land/landScene'
import type { Fall, LandPorts, News } from '../land/ports'
import { paintFace } from '../land/view/face'
import { FAR_INK } from '../paint/space'
import { globeTime, type World } from '../system/storySystem'
import type { BeltPost } from '../belt/beltPost'
import type { Post } from '../station/post'
import { smooth } from '../base/math'
import type { Screen } from '../base/screen'
import type { FlightScene } from './flightScene'
import type { Scene } from './scene'

/* A globe is never made larger than this for a landing. */
const LARGEST = 430

/* From this far of its middle, in its radii, a click on a world's disc is a landing, and how near the disc's rim that click may be. */
const REACH = { ship: 1.5, rim: 0.97 }

/* Come down on at a dash she lands hard, and her legs take it: from this speed on, in cells a second, and as hard as it gets. A click that flies her there brings her slowly. */
const DASH = { from: 260, most: 520 }

/* Seconds between two looks at whether the worlds have changed while she stands on one. */
const RENEW_S = 1

export interface LandingPorts {
  scene: FlightScene
  flight: Flight
  globes: GlobeClient
  input: Input
  /* The game's own time when she came to this star. */
  since: number
  calm: boolean
  news(slot: number, moon: number): News
  sow: LandPorts['sow']
  runTo: LandPorts['runTo']
  /* The worlds of this star may look otherwise by now: their globes are to be made again. It is asked for while she stands on one, and as she rises. */
  renew(): void
  finds: LandPorts['finds']
  gear: LandPorts['gear']
  deeds: LandPorts['deeds']
  /* An act the hints show was done. */
  did(act: Act): void
  /* She can leap to other stars. */
  leaps(): boolean
  /* The dark station of this star. */
  post: Post | null
  /* The great rocks of its belt. */
  belt: BeltPost | null
}

/* The flight and the landings of one system, one at a time: a click on the world she is over takes her down. */
export class Landings implements Scene {
  readonly land: LandScene
  private readonly sky: SkyCues
  private readonly ground: GroundCues
  private world: World | null = null
  private time = 0
  private light = 0
  private renewed = 0
  private nowS = 0

  constructor(private readonly ports: LandingPorts) {
    const { input, flight, calm, sow, runTo, finds, gear, deeds } = ports
    this.land = new LandScene({
      dash: ports.scene.dash, input, needs: flight.needs, finds, gear, deeds, calm, sow, runTo,
      face: (r, nowS) => (this.world === null ? null : ports.globes.world(this.world.id, r, this.light, this.time, nowS)),
      behind: (s, x, y, r, nowS) => this.behind(s, x, y, r, nowS),
      news: () => {
        const w = this.world
        return ports.news(w === null ? -1 : flight.system.facts.planets[w.planet].slot, w?.moon ?? -1)
      },
      done: (over) => this.rise(over),
      worldOf: (limb) => (GROWTHS[limb].old ? ports.scene.glint : ports.scene.rift)?.face(this.nowS) ?? null,
    })
    this.sky = new SkyCues(ports.scene, finds, ports)
    this.ground = new GroundCues(this.land, input, ports.did)
  }

  get flight(): Flight {
    return this.ports.flight
  }

  get place(): Place {
    return this.stop?.place ?? (this.down ? this.ground : this.sky).place
  }

  cues(): readonly Cue[] {
    const { stop } = this
    return stop !== null && stop.place !== null ? stop.cues() : (this.down ? this.ground : this.sky).cues()
  }

  /* What she lies at or is drawn to. */
  private get stop(): Post | BeltPost | null {
    const { post, belt } = this.ports
    return post?.busy === true ? post : belt?.busy === true ? belt : null
  }

  /* He is out of her in open space. */
  get out(): boolean {
    return this.stop?.out === true
  }

  get down(): boolean {
    return this.world !== null
  }

  /* The planet she stands on, by its slot; -1 in space and on a moon. */
  get on(): number {
    const { world, ports } = this
    return world === null || world.moon >= 0 ? -1 : ports.flight.system.facts.planets[world.planet].slot
  }

  get asleep(): boolean {
    return this.down && this.land.board.sleep.asleep
  }

  /* Nobody is at the page: the years he sleeps away stop at once, and what his hands work at is let go. */
  wake(): void {
    this.land.board.sleep.wake()
    this.land.works.hands.halt()
  }

  fit(s: Screen): void {
    this.ports.scene.fit(s)
    this.land.fit(s)
    this.ports.post?.fit(s)
    this.ports.belt?.fit(s)
  }

  step(dt: number): void {
    if (this.world !== null) {
      this.land.step(dt)
      this.ground.step(dt)
      this.renewed += dt
      if (this.renewed > RENEW_S && !this.asleep) {
        this.renewed = 0
        this.ports.renew()
      }
      return
    }
    const { stop, ports: { scene, input, post, belt } } = this
    if (stop?.out === true) {
      stop.step(dt)
      return
    }
    scene.voice?.press()
    if (stop === null) {
      scene.lift(dt, 1)
      if (scene.hands === RESTING) {
        scene.hands = input
      }
    }
    post?.mind(dt)
    belt?.mind(dt)
    if (!this.pointed()) {
      this.ports.scene.step(dt)
      this.sky.step()
    }
  }

  /* A click on the disc she hangs over. */
  private pointed(): boolean {
    const { flight, input, globes } = this.ports
    const { lens, ship } = flight
    const w = ship.field.world
    if (w === null || !input.clicked || globes.turnOf(w.id) === null || Math.hypot(ship.x - w.x, ship.y - w.y) > w.r * REACH.ship || !canLand(rigPrepsOf(flight.system)[w.id].prep)) {
      return false
    }
    const r = w.r * lens.z
    const u = (input.mx - lens.x(w.x)) / r
    const v = (input.my - lens.y(w.y)) / r
    if (Math.hypot(u, v) > REACH.rim) {
      return false
    }
    this.begin(w, u, v)
    this.ports.did('land')
    return true
  }

  begin(w: World, u: number, v: number): void {
    const { flight, since, globes } = this.ports
    const { lens, ship, system } = flight
    const planet = system.facts.planets[w.planet]
    this.world = w
    this.seek(w)
    this.light = Math.atan2(-w.y, -w.x)
    this.time = globeTime(since, flight.t)
    const fall: Fall = {
      prep: rigPrepsOf(system)[w.id].prep, sysId: system.facts.sysId, slot: planet.slot, moon: w.moon, u, v,
      light: { x: Math.cos(this.light), y: Math.sin(this.light) }, time: this.time, turn: globes.turnOf(w.id) ?? 0,
      ship: { x: lens.px, y: lens.py, heading: ship.heading, len: flight.size },
      world: { x: lens.x(w.x), y: lens.y(w.y), r: w.r * lens.z },
      air: FAR_INK[w.cls],
      fast: smooth(DASH.from, DASH.most, ship.speed),
    }
    this.land.begin(fall)
  }

  /* The old ship has her place before one comes down on her world. */
  private seek(w: World): void {
    const { flight, finds, scene } = this.ports
    if (oldWorldOf(flight.system, finds) === w) {
      scene.glint?.find(w)
    }
  }

  private behind(s: Screen, x: number, y: number, r: number, nowS: number): void {
    const { scene, flight, globes } = this.ports
    const { system } = flight
    const w = this.world
    scene.sky(s)
    if (w === null) {
      return
    }
    const z = r / w.r
    const sx = x - w.x * z
    const sy = y - w.y * z
    const sunR = system.sunR * z
    if (Math.hypot(sx - s.w / 2, sy - s.h / 2) < sunR + s.w) {
      const sheet = globes.sun(Math.min(LARGEST, sunR), flight.t * 0.02, flight.t, nowS)
      if (sheet !== null) {
        paintFace(s, sheet, sx, sy, sunR, 1)
      }
    }
    for (const o of system.worlds) {
      const or = o.r * z
      const ox = x + (o.x - w.x) * z
      const oy = y + (o.y - w.y) * z
      if (o === w || or < 2.6 || ox + or < 0 || oy + or < 0 || ox - or > s.w || oy - or > s.h) {
        continue
      }
      const sheet = globes.world(o.id, Math.min(LARGEST, or), Math.atan2(-o.y, -o.x), this.time, nowS)
      if (sheet !== null) {
        paintFace(s, sheet, ox, oy, or, 1)
      }
    }
  }

  private rise(over: { u: number; v: number } | null): void {
    const { flight, renew, input } = this.ports
    const w = this.world
    this.world = null
    this.ports.news(-1, -1)
    if (w !== null) {
      const { ship } = flight
      ship.x = w.x + (over?.u ?? 0) * w.r
      ship.y = w.y + (over?.v ?? 0) * w.r
      ship.vx = w.vx
      ship.vy = w.vy
      ship.heading = this.land.ship.heading
    }
    flight.pilot.goal = null
    input.forget()
    renew()
  }

  paint(s: Screen, nowS: number): void {
    const { post, belt, scene } = this.ports
    const flown = belt?.shows === true ? belt : post?.out === true ? post : scene
    const on = this.world === null ? flown : this.land
    this.nowS = nowS
    on.paint(s, nowS)
  }
}
