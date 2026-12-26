import type { Flight } from '../flight/flight'
import type { GlobeClient } from '../globes/globeClient'
import { rigPrepsOf } from '../globes/rigPreps'
import { oldWorldOf } from '../glint/oldWorld'
import { GROWTHS } from '../grow/grow.constants'
import { canLand } from '../land/ground/groundWorld'
import type { Input } from '../flight/input'
import { RESTING } from '../flight/pilot'
import type { Act, Cue, Place } from '../hints/cue'
import { GroundCard } from '../dash/card/groundCard'
import { GroundCues } from '../hints/groundCues'
import { seenFrom } from '../hints/placing'
import { SkyCues } from '../hints/skyCues'
import type { Near } from '../land/near/near'
import { LandScene } from '../land/landScene'
import type { Fall, LandPorts, News } from '../land/ports'
import { VEIL } from '../land/view/sky/clouds.constants'
import { FAR_INK } from '../paint/space'
import { glowOf } from '../paint/worldPaint'
import { globeTime, type World } from '../system/storySystem'
import type { BeltPost } from '../belt/beltPost'
import type { Post } from '../station/post'
import { smooth } from '../base/math'
import type { Screen } from '../base/screen'
import type { FlightScene } from './flightScene'
import type { Scene } from './scene'

/* From this far of its middle, in its radii, a click on a world's disc is a landing, and how near the disc's rim that click may be. */
const REACH = { ship: 1.5, rim: 0.97 }

/* Come down on at a dash she lands hard, and her legs take it: from this speed on, in cells a second, and as hard as it gets. A click that flies her there brings her slowly. */
const DASH = { from: 120, most: 230 }

/* Seconds between two looks at whether the worlds have changed while she stands on one. */
const RENEW_S = 1

export interface LandingPorts {
  scene: FlightScene
  flight: Flight
  globes: GlobeClient
  input: Input
  near: Near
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
  /* What stands at this star: a dark station, or a yard. */
  post: Post | null
  /* The great rocks of its belt. */
  belt: BeltPost | null
}

/* The flight and the landings of one system, one at a time: a click on the world she is over takes her down. */
export class Landings implements Scene {
  readonly land: LandScene
  private readonly sky: SkyCues
  private readonly ground: GroundCues
  private readonly card: GroundCard
  private world: World | null = null
  private time = 0
  private light = 0
  private renewed = 0
  private nowS = 0

  constructor(private readonly ports: LandingPorts) {
    const { input, flight, calm, sow, runTo, finds, gear, deeds } = ports
    this.land = new LandScene({
      dash: ports.scene.dash, input, near: ports.near, needs: flight.needs, finds, gear, deeds, calm, sow, runTo,
      face: (r, nowS) => (this.world === null ? null : ports.globes.world(this.world.id, r, this.light, this.time, nowS)),
      behind: (s, x, y, r, nowS) => this.behind(s, x, y, r, nowS),
      before: (s, x, y, r, nowS) => this.before(s, x, y, r, nowS),
      pane: (s, share) => {
        if (share > 0) {
          ports.scene.pane(s, 1, 1, share)
        }
      },
      news: () => {
        const w = this.world
        return ports.news(w === null ? -1 : flight.system.facts.planets[w.planet].slot, w?.moon ?? -1)
      },
      done: (over) => this.rise(over),
      worldOf: (limb) => (GROWTHS[limb].old ? ports.scene.glint : ports.scene.rift)?.face(this.nowS) ?? null,
    })
    this.sky = new SkyCues(ports.scene, finds, ports)
    this.ground = new GroundCues(this.land, input, ports.did)
    this.card = new GroundCard(this.land, input, finds.lore, calm)
  }

  get flight(): Flight {
    return this.ports.flight
  }

  get place(): Place {
    return this.whole ? this.sky.place : this.stop?.place ?? (this.down ? this.ground : this.sky).place
  }

  cues(): readonly Cue[] {
    const { stop } = this
    if (this.whole) {
      return this.sky.cues()
    }
    /* One thing is told at a time. */
    if (stop === null && (this.down ? this.card.asked : (this.ports.scene.voice?.answers.of ?? null)) !== null) {
      return []
    }
    return stop !== null && stop.place !== null ? stop.cues() : this.down ? this.ground.cues().map((cue) => seenFrom(this.land.near, cue)) : this.sky.cues()
  }

  /* The whole system is in the picture. */
  private get whole(): boolean {
    return !this.down && !this.out && this.flight.whole.open
  }

  /* Something stands there from now on. */
  founds(post: Post | null, s: Screen): void {
    this.ports.post = post
    post?.fit(s)
  }

  get founded(): boolean {
    return this.ports.post !== null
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
    const { scene, flight } = this.ports
    scene.fit(s)
    this.land.fit(s)
    const { fall } = this.land
    if (this.world !== null && fall !== null) {
      flight.look(s.w, s.h)
      Object.assign(fall, this.seenAt(this.world))
    }
    this.ports.post?.fit(s)
    this.ports.belt?.fit(s)
  }

  /* What she told of herself before is over: nothing of it comes back later. */
  hush(): void {
    this.ports.scene.voice?.rest()
    this.card.rest()
  }

  step(dt: number): void {
    if (this.world !== null) {
      this.ports.scene.voice?.rest()
      this.land.step(dt)
      this.ground.step(dt)
      this.card.step(dt)
      this.flight.fade(dt)
      this.renewed += dt
      if (this.renewed > RENEW_S && !this.asleep) {
        this.renewed = 0
        this.ports.renew()
      }
      return
    }
    const { stop, ports: { scene, input, post, belt } } = this
    if (stop?.out === true) {
      scene.voice?.rest()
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
    if (w === null || !input.clicked || flight.whole.open || globes.turnOf(w.id) === null || Math.hypot(ship.x - w.x, ship.y - w.y) > w.r * REACH.ship || !canLand(rigPrepsOf(flight.system)[w.id].prep)) {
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
      ...this.seenAt(w),
      slide: { x: (ship.vx - w.vx) * lens.z, y: (ship.vy - w.vy) * lens.z },
      air: FAR_INK[w.cls],
      glow: glowOf(w),
      fast: smooth(DASH.from, DASH.most, ship.speed),
    }
    this.land.begin(fall)
    flight.whole.rest()
  }

  /* Where she and the world are on the picture of the flight. */
  private seenAt(w: World): Pick<Fall, 'ship' | 'world'> {
    const { lens, ship, size } = this.flight
    return {
      ship: { x: lens.px, y: lens.py, heading: ship.heading, len: size },
      world: { x: lens.x(w.x), y: lens.y(w.y), r: w.r * lens.z },
    }
  }

  /* The old ship has her place before one comes down on her world. */
  private seek(w: World): void {
    const { flight, finds, scene } = this.ports
    if (oldWorldOf(flight.system, finds) === w) {
      scene.glint?.find(w)
    }
  }

  /* The flight's own picture goes on round the disc: its lens follows the world as it swells. */
  private behind(s: Screen, x: number, y: number, r: number, nowS: number): void {
    const { scene, flight } = this.ports
    const { lens, system, far } = flight
    const w = this.world
    if (w !== null) {
      const { sx, sy } = this.land.here.view
      lens.hang(w.x, w.y, x, y, r / w.r, sx, sy)
      far.place(lens, system.sunR)
      scene.behind(s, nowS, system.worlds.indexOf(w), this.land.way.rush)
    }
  }

  /* What lies before it, and what is left of her flight. */
  private before(s: Screen, x: number, y: number, r: number, nowS: number): void {
    const { scene, flight: { lens, system } } = this.ports
    const { world: w, land: { way, here: { view }, fall } } = this
    if (w !== null && fall !== null) {
      lens.hang(w.x, w.y, x, y, r / w.r, view.sx, view.sy)
      scene.before(s, nowS, system.worlds.indexOf(w) + 1, 1 - smooth(0, VEIL.from, way.q))
      scene.wake(s, way.rush, fall.ship.len)
    }
  }

  private rise(over: { u: number; v: number } | null): void {
    const { flight, renew, input } = this.ports
    const w = this.world
    this.world = null
    input.see(1, 0, 0)
    this.ports.news(-1, -1)
    if (w !== null) {
      flight.put(w, over ?? { u: 0, v: 0 }, this.land.ship.heading)
      flight.look(this.land.w, this.land.h)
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
    if (on === this.land) {
      this.card.paint(s)
    }
  }
}
