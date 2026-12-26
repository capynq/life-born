import { clamp, smooth } from '../base/math'
import { Dissolve } from '../base/dissolve'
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
import type { Plan, StillPlan } from './plans/plan'
import { PLANS } from './plans/plans'
import type { Nearby } from './relay/relay'
import { StationScene } from './stationScene'
import { Faraway } from './view/faraway'
import { Sheets, type Laid } from './view/sheets'
import { MAKES_MS, SHOWS_S } from './view/view.constants'
import { YardView } from './view/yardView'
import { Yard, type Makers } from './yard/yard'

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
  /* The stars about this one, the nearest first. */
  around(): readonly Nearby[]
  /* Her star or its worlds may be others by now: it is asked for as he comes aboard. */
  renew(): void
  /* The people of the yard here, if it is one, and the year it is. */
  makers: Makers | null
  year(): number
}

/* Something that stands there, as it is painted. */
interface Stands { plan: Plan; sheets: Laid; far: Faraway }

function stillOne(kind: StillPlan['kind']): Stands {
  const sheets = new Sheets(PLANS[kind])
  return { plan: sheets.plan, sheets, far: new Faraway(sheets) }
}

const AWAY = ['KeyW', 'KeyA', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight']
const OUT = ['KeyE', 'KeyS', 'ArrowDown']

/* What stands at this star, dark or alive: how it is seen from the ship, how she lies at it, and the pilot out there on foot. */
export class Post {
  readonly berth: Berth
  readonly station: StationScene
  /* He is out of her. */
  out = false
  private asked = false
  readonly sheets: Laid
  readonly yard: Yard | null
  private readonly view: YardView | null
  private readonly plan: Plan
  private readonly far: Faraway
  private readonly made: Generator<void>
  private readonly cue: HullCues
  /* Her own time when it was all painted. */
  private whole = false
  private seenAt: number | null = null
  private readonly fade = new Dissolve()

  /* None where no planet is left for it to go round, or no people for its yard. */
  static at(ports: PostPorts): Post | null {
    if (ports.kept.kind === 'yard' && ports.makers === null) {
      return null
    }
    const { worlds, facts } = ports.scene.flight.system
    const world = worlds.find((w) => w.moon < 0 && facts.planets[w.planet].slot === ports.kept.slot) ?? worlds.find((w) => w.moon < 0)
    return world === undefined ? null : new Post(ports, world)
  }

  private constructor(private readonly ports: PostPorts, world: World) {
    const { scene, input, calm, kept, did, gives, globes, since, around, makers, year } = ports
    const { flight } = scene
    this.yard = kept.yard === undefined || makers === null ? null : new Yard(kept.yard, makers, year, calm)
    this.view = this.yard === null ? null : new YardView(this.yard, calm)
    const { plan, sheets, far } = this.yard ?? stillOne(kept.kind === 'yard' ? 'watch' : kept.kind)
    this.plan = plan
    this.sheets = sheets
    this.far = far
    this.berth = new Berth(world, this.plan)
    this.berth.known = kept.spent || kept.got.length > 0
    const light = Math.atan2(-world.y, -world.x)
    this.made = this.make({ x: Math.cos(light) * 0.62, y: Math.min(-0.3, Math.sin(light) * 0.75) })
    this.station = new StationScene({
      input, calm, kept, sheets: this.sheets, far: this.far, yard: this.yard, view: this.view, did, gives, around,
      sky: (s) => scene.sky(s),
      world: (r, nowS) => globes.world(world.id, r, Math.atan2(-world.y, -world.x), globeTime(since, flight.t), nowS),
      ship: (s, X, Y, g) => scene.lying(s, X + this.plan.dock.x * g, Y + this.plan.dock.y * g, { size: g }),
      done: () => this.home(),
    })
    this.cue = new HullCues(this.station)
    flight.system.anchors.push(this.berth)
    scene.beside.push(this)
  }

  private *make(sun: { x: number; y: number }): Generator<void> {
    if (this.yard !== null) {
      yield* this.yard.make(sun)
    } else {
      yield* this.sheets.make(sun)
      yield* this.far.make()
    }
    if (this.view !== null) {
      yield* this.view.make(sun)
    }
    this.whole = true
  }

  /* She is at it, and her keys mean other things. */
  get busy(): boolean {
    return this.berth.state !== 'free'
  }

  get place(): Place | null {
    return this.out ? (this.station.walker.body.mode === 'mast' ? 'mast' : 'hull') : this.berth.state === 'held' ? 'held' : null
  }

  cues(): readonly Cue[] {
    if (this.out) {
      return this.cue.all()
    }
    if (!this.ready) {
      return []
    }
    const { lens } = this.ports.scene.flight
    return [{ act: 'out', x: lens.px + this.plan.dock.out - this.plan.dock.x, y: lens.py + 24, hang: lens.py + 24, film: 'hullOut' }]
  }

  /* He can step out. */
  private get ready(): boolean {
    return this.whole && this.berth.close >= 1 && !this.ports.scene.flight.whole.away
  }

  /* She lies at it, or is drawn to it: then her keys mean other things. */
  mind(dt: number): void {
    const { berth, ports: { scene, input } } = this
    this.yard?.step(dt, null)
    if (berth.state === 'free') {
      return
    }
    scene.lift(dt, 1)
    scene.flight.pilot.goal = null
    scene.hands = RESTING
    if (berth.state === 'drawn') {
      input.forget()
      return
    }
    const clicked = input.click()
    if (OUT.some((k) => input.took(k)) || (clicked && this.pointed())) {
      const { whole } = scene.flight
      this.asked = !whole.away
      whole.home()
    } else if ((clicked && this.ready) || AWAY.some((k) => input.took(k))) {
      this.asked = false
      berth.loose()
      scene.hands = input
    }
    this.goes()
  }

  /* He asked to step out, and does as soon as the picture has closed in. */
  private goes(): void {
    if (this.asked && this.berth.state === 'held' && this.ready) {
      this.asked = false
      this.leave()
    }
  }

  /* Whether the pointer is on the ship or on the hull, however small these still are. */
  private pointed(): boolean {
    const { input, scene } = this.ports
    const { lens, whole } = scene.flight
    if (whole.open) {
      return false
    }
    const { scale } = this.berth
    const [x, y] = [(input.mx - lens.px) / scale + this.plan.dock.x, (input.my - lens.py) / scale + this.plan.dock.y]
    const near = Math.hypot(input.mx - lens.px, input.my - lens.py) < this.plan.dock.len / 2
    return near || this.sheets.hull.there[this.sheets.hull.at(x, y)] === 1
  }

  leave(): void {
    this.out = true
    this.station.begin()
    this.ports.did('out')
  }

  private home(): void {
    this.out = false
    this.berth.comes(this.station.eyes.gone)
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
    this.yard?.paints(MAKES_MS)
    this.station.paint(s, nowS)
    this.ports.scene.sill(s)
    this.station.pointerOn(s)
  }

  /* Seen from the ship, before the worlds and behind her. */
  beside(s: Screen): void {
    const { berth, ports: { scene, calm }, far, plan: { dock, lamp: at } } = this
    if (!this.whole) {
      const from = performance.now()
      while (!this.whole && performance.now() - from < MAKES_MS) {
        this.made.next()
      }
      return
    }
    const { lens, t } = scene.flight
    this.seenAt ??= t
    const g = berth.size(lens.z)
    const off = lens.aside(berth.x, berth.y)
    const [X, Y] = [lens.x(berth.x) + off.x - dock.x * g, lens.y(berth.y) + off.y - dock.y * g]
    berth.known ||= scene.flight.camera.far === 1 && lens.all === 0 && X > 0 && Y > 0 && X < lens.w && Y < lens.h
    /* One she has not found is not given away by the view of the whole system. */
    const a = clamp((t - this.seenAt) / SHOWS_S) * (berth.known ? 1 : 1 - smooth(0, WHOLE.from, lens.all))
    if (a === 0) {
      return
    }
    if (this.yard !== null) {
      this.alive(s, X, Y, g, a)
      return
    }
    if (g >= 1) {
      this.sheets.lay(s, Math.round(X), Math.round(Y), 0)
      this.station.lights(s, Math.round(X), Math.round(Y))
      return
    }
    far.paint(s, X, Y, g, a)
    const lamp = a * smooth(LAMP_OUT, 1, scene.flight.camera.out)
    if (lamp > 0) {
      far.lamp(s, X, Y, g, lamp, { t, calm, at })
      this.station.relay?.paint(s, X, Y, g, lamp, { t, calm })
    }
  }

  /* The living yard, all at once with its folk and its lights. */
  private alive(s: Screen, X: number, Y: number, g: number, a: number): void {
    const { yard, view, far, sheets, fade, ports: { scene } } = this
    if (yard === null || view === null) {
      return
    }
    const shows = a * smooth(LAMP_OUT, 1, scene.flight.camera.out)
    if (shows <= 0) {
      return
    }
    yard.paints(MAKES_MS)
    if (shows < 1) {
      fade.take(s)
    }
    const [x, y] = [Math.round(X), Math.round(Y)]
    view.behind(s, x, y, g)
    if (g >= 1) {
      sheets.lay(s, x, y, 0)
    } else {
      far.paint(s, x, y, g, 1)
    }
    view.over(s, x, y, g, null)
    fade.over(s, 1 - shows)
  }
}
