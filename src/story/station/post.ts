import { clamp, smooth } from '../base/math'
import type { Screen } from '../base/screen'
import type { Input } from '../flight/input'
import { RESTING } from '../flight/pilot'
import type { GlobeClient } from '../globes/globeClient'
import type { Act, Cue, Place } from '../hints/cue'
import type { FlightScene } from '../play/flightScene'
import { globeTime, type World } from '../system/storySystem'
import { WHOLE } from '../view/whole.constants'
import { Berth } from './berth'
import { LAMP_OUT } from './berth.constants'
import type { Load } from './loads/carry.constants'
import { HullCues } from './hullCues'
import type { StationKept } from './kept'
import { StationScene } from './stationScene'
import { Faraway } from './view/faraway'
import { paintLamp } from './view/paintStation'
import { Sheets } from './view/sheets'
import { MAKES_MS, SHOWS_S } from './view/view.constants'
import { DOCK } from './walk/walk.constants'

export interface PostPorts {
  scene: FlightScene
  globes: GlobeClient
  input: Input
  kept: StationKept
  /* The game's own time when she came to this star. */
  since: number
  calm: boolean
  did(act: Act): void
  gives(load: Load): void
  /* Her star or its worlds may be others by now: it is asked for as he comes aboard. */
  renew(): void
}

const AWAY = ['KeyW', 'KeyA', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight']
const OUT = ['KeyE', 'KeyS', 'ArrowDown']

/* The dark station of this star: how it is seen from the ship, how she lies at it, and the pilot out there on foot. */
export class Post {
  readonly berth: Berth
  readonly station: StationScene
  /* He is out of her. */
  out = false
  readonly sheets = new Sheets()
  private readonly far = new Faraway(this.sheets)
  private readonly made: Generator<void>
  private readonly cue: HullCues
  /* Her own time when it was all painted. */
  private seenAt: number | null = null

  /* None where no planet is left for it to go round. */
  static at(ports: PostPorts): Post | null {
    const { worlds, facts } = ports.scene.flight.system
    const world = worlds.find((w) => w.moon < 0 && facts.planets[w.planet].slot === ports.kept.slot) ?? worlds.find((w) => w.moon < 0)
    return world === undefined ? null : new Post(ports, world)
  }

  private constructor(private readonly ports: PostPorts, world: World) {
    const { scene, input, calm, kept, did, gives, globes, since } = ports
    const { flight } = scene
    this.berth = new Berth(world)
    this.berth.known = kept.spent || kept.got.length > 0
    const light = Math.atan2(-world.y, -world.x)
    this.made = this.make({ x: Math.cos(light) * 0.62, y: Math.min(-0.3, Math.sin(light) * 0.75) })
    this.station = new StationScene({
      input, calm, kept, sheets: this.sheets, did, gives,
      sky: (s) => scene.sky(s),
      world: (r, nowS) => globes.world(world.id, r, Math.atan2(-world.y, -world.x), globeTime(since, flight.t), nowS),
      ship: (s, X, Y) => scene.lying(s, X + DOCK.x, Y + DOCK.y),
      done: () => this.home(),
    })
    this.cue = new HullCues(this.station)
    flight.system.anchors.push(this.berth)
    scene.beside.push(this)
  }

  private *make(sun: { x: number; y: number }): Generator<void> {
    yield* this.sheets.make(sun)
    yield* this.far.make()
  }

  /* She is at it, and her keys mean other things. */
  get busy(): boolean {
    return this.berth.state !== 'free'
  }

  get place(): Place | null {
    return this.out ? 'hull' : this.berth.state === 'held' ? 'held' : null
  }

  cues(): readonly Cue[] {
    if (this.out) {
      return this.cue.all()
    }
    if (!this.far.ready) {
      return []
    }
    const { lens } = this.ports.scene.flight
    return [{ act: 'out', x: lens.px + DOCK.out - DOCK.x, y: lens.py + 24, hang: lens.py + 24 }]
  }

  /* She lies at it, or is drawn to it: then her keys mean other things. */
  mind(dt: number): void {
    const { berth, ports: { scene, input } } = this
    if (berth.state === 'free') {
      return
    }
    scene.lift(dt, 1)
    scene.flight.pilot.goal = null
    scene.hands = RESTING
    if (berth.state === 'drawn') {
      input.forget()
    } else if (OUT.some((k) => input.took(k)) || (input.clicked && this.pointed())) {
      const { whole } = scene.flight
      if (whole.away) {
        input.click()
        whole.home()
      } else if (this.far.ready) {
        this.leave()
      }
    } else if (input.clicked || AWAY.some((k) => input.took(k))) {
      berth.loose()
      scene.hands = input
    }
  }

  /* Whether the pointer is on the ship or on the hull. */
  private pointed(): boolean {
    const { input, scene } = this.ports
    const { lens, whole } = scene.flight
    if (whole.open) {
      return false
    }
    const [x, y] = [input.mx - lens.px + DOCK.x, input.my - lens.py + DOCK.y]
    const near = Math.hypot(input.mx - lens.px, input.my - lens.py) < DOCK.len / 2
    return near || this.sheets.hull.there[this.sheets.hull.at(x, y)] === 1
  }

  leave(): void {
    this.out = true
    this.station.begin()
    this.ports.did('out')
  }

  private home(): void {
    this.out = false
    this.ports.input.forget()
    this.ports.renew()
  }

  /* Out there he uses up her air as he does on the ground. */
  step(dt: number): void {
    const { needs, ship } = this.ports.scene.flight
    needs.step(dt, 0, ship.field.near)
    this.ports.scene.lift(dt, 0)
    this.station.step(dt)
  }

  fit(s: Screen): void {
    this.station.fit(s)
  }

  paint(s: Screen, nowS: number): void {
    this.station.paint(s, nowS)
    this.ports.scene.sill(s)
    this.station.pointerOn(s)
  }

  /* Seen from the ship, before the worlds and behind her. */
  beside(s: Screen): void {
    const { berth, ports: { scene, calm }, far } = this
    if (!far.ready) {
      const from = performance.now()
      while (!far.ready && performance.now() - from < MAKES_MS) {
        this.made.next()
      }
      return
    }
    const { lens, t } = scene.flight
    this.seenAt ??= t
    const g = berth.size(lens.z)
    const off = lens.aside(berth.x, berth.y)
    const [X, Y] = [lens.x(berth.x) + off.x - DOCK.x * g, lens.y(berth.y) + off.y - DOCK.y * g]
    berth.known ||= scene.flight.camera.far === 1 && lens.all === 0 && X > 0 && Y > 0 && X < lens.w && Y < lens.h
    /* One she has not found is not given away by the view of the whole system. */
    const a = clamp((t - this.seenAt) / SHOWS_S) * (berth.known ? 1 : 1 - smooth(0, WHOLE.from, lens.all))
    if (a === 0) {
      return
    }
    if (g >= 1) {
      this.sheets.lay(s, Math.round(X), Math.round(Y), 0)
      paintLamp(s, Math.round(X), Math.round(Y), this.station.t, calm)
      return
    }
    far.paint(s, X, Y, g, a)
    const lamp = a * smooth(LAMP_OUT, 1, scene.flight.camera.out)
    if (lamp > 0) {
      far.lamp(s, X, Y, g, lamp, t, calm)
    }
  }
}
