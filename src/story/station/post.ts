import { smooth } from '../base/math'
import type { Screen } from '../base/screen'
import type { Into } from '../dash/dash.constants'
import type { Input } from '../flight/input'
import { KEYS } from '../flight/keys.constants'
import { Leave } from '../flight/leave'
import { RESTING } from '../flight/pilot'
import type { GlobeClient } from '../globes/globeClient'
import type { Act, Cue, Place } from '../hints/cue'
import type { FlightScene } from '../play/flightScene'
import { moored } from '../system/anchor'
import { globeTime, type World } from '../system/storySystem'
import { WHOLE } from '../view/whole.constants'
import { Berth } from './berth'
import { OFFERS } from './berth.constants'
import type { Load } from './loads/carry.constants'
import { paintLeave } from '../hints/paintHints'
import type { LandPorts } from '../land/ports'
import { HullCues } from './hullCues'
import type { StationKept } from './kept'
import { roundOf } from './ofPeople'
import type { Plan } from './plans/plan'
import type { Nearby } from './relay/relay'
import { StationScene } from './stationScene'
import type { Laid } from './view/sheets'
import { CUE, HASTENS_MS, MAKES_MS } from './view/view.constants'
import type { Faraway } from './view/faraway'
import { YardView } from './view/yardView'
import { StationZoom } from './zoom/stationZoom'
import { backed, isOn, lies, type Lies } from './reach/lies'
import { Making } from './reach/making'
import { Offer } from './reach/offer'
import { Standing, stillOne } from './reach/standing'
import { Yard, type Makers } from './yard/yard'

export interface PostPorts {
  scene: FlightScene
  globes: GlobeClient
  input: Input
  kept: StationKept
  /* The game's own time when she came to this star. */
  since: number
  calm: boolean
  /* What he wears and holds. */
  gear?: LandPorts['gear']
  did(act: Act): void
  gives(load: Load): readonly Into[] | void
  /* The stars about this one, the nearest first. */
  around(): readonly Nearby[]
  /* Her star or its worlds may be others by now: it is asked for as he comes aboard. */
  renew(): void
  /* The people of the yard here, if it is one, and the year it is. */
  makers: Makers | null
  year(): number
}

/* What stands at this star, dark or alive: how it is seen from the ship, how she lies at it, and the pilot out there on foot. */
export class Post {
  readonly berth: Berth
  readonly station: StationScene
  private readonly leaving = new Leave()
  /* He is out of her. */
  out = false
  /* What was asked for last and waits for the picture: he steps out once the view has come to her, or she leaves once it is the flight's own again. One takes the place of the other. */
  private wish: 'out' | 'away' | null = null
  /* She lies there since she came. */
  private came = false
  /* He has seen it from afar since he last did a thing out there. */
  private drew = false
  readonly calls: Offer
  readonly sheets: Laid
  readonly yard: Yard | null
  private readonly view: YardView | null
  private readonly plan: Plan
  readonly seen: Lies
  private readonly standing: Standing
  readonly made: Making
  private readonly cue: HullCues

  /* None where no planet is left for it to go round, or no people for its yard. */
  static at(ports: PostPorts): Post | null {
    const world = roundOf(ports.kept, ports.makers, ports.scene.flight.system)
    return world === null ? null : new Post(ports, world)
  }

  private constructor(private readonly ports: PostPorts, world: World) {
    const { scene, input, calm, kept, gear, did, gives, globes, since, around, makers, year } = ports
    const { flight } = scene
    this.yard = kept.yard === undefined || makers === null ? null : new Yard(kept.yard, makers, year, calm)
    this.view = this.yard === null ? null : new YardView(this.yard, calm)
    const { plan, sheets, far } = this.yard ?? stillOne(kept.kind === 'yard' ? 'watch' : kept.kind, kept.seed ?? 0)
    this.plan = plan
    if (this.view !== null) {
      const { worlds } = flight.system
      const all = [world, ...worlds.filter((w) => w !== world)]
      this.view.rooms.beyond = (k, r) => {
        const w = all[k % all.length]
        return globes.world(w.id, r, Math.atan2(-w.y, -w.x), globeTime(since, flight.t), performance.now() / 1000, true)
      }
    }
    this.sheets = sheets
    this.berth = new Berth(world, plan, new StationZoom(plan, calm))
    this.calls = new Offer(this.berth, plan, flight, calm)
    this.berth.there = 0
    this.berth.known = kept.spent || kept.got.length > 0
    const light = Math.atan2(-world.y, -world.x)
    this.made = new Making(this.make(far, { x: Math.cos(light) * 0.62, y: Math.min(-0.3, Math.sin(light) * 0.75) }))
    this.station = new StationScene({
      input, calm, kept, sheets: this.sheets, far, yard: this.yard, view: this.view, zoom: this.berth.zoom, gear, did, gives, around,
      sky: (s) => scene.sky(s),
      world: (r, nowS) => globes.world(world.id, r, Math.atan2(-world.y, -world.x), globeTime(since, flight.t), nowS),
      ship: (s, X, Y, g) => scene.lying(s, X + this.plan.dock.x * g, Y + this.plan.dock.y * g, { size: g }),
      airs: (much) => scene.flight.needs.give({ air: -much, fuel: 0 }),
      hurts: scene.flight.needs.hurts,
      done: () => this.boards(),
    })
    this.seen = { plan: this.plan, berth: this.berth, station: this.station, lens: ports.scene.flight.lens }
    this.standing = new Standing({ plan, sheets, far }, this.yard === null || this.view === null ? null : { yard: this.yard, view: this.view }, this.station, flight, calm)
    this.cue = new HullCues(this.station, calm)
    flight.system.anchors.push(this.berth)
    scene.beside.push(this)
  }

  private *make(far: Faraway, sun: { x: number; y: number }): Generator<void> {
    if (this.yard !== null) {
      yield* this.yard.make(sun)
    } else {
      yield* this.sheets.make(sun)
      yield* far.make()
      yield* this.station.faults?.readies() ?? []
    }
    if (this.view !== null) {
      yield* this.view.make(sun)
    }
  }

  /* She is at it, and her keys mean other things. */
  get busy(): boolean {
    return this.berth.state !== 'free'
  }

  get place(): Place | null {
    if (this.afar) {
      return 'none'
    }
    const { out, berth, station: { fetcher, walker: { body } } } = this
    if (!out) {
      return berth.state === 'held' ? 'held' : null
    }
    return fetcher.has ? 'drawn' : body.mode === 'mast' ? 'mast' : 'hull'
  }

  /* She can be brought here by a key: what shows that. */
  get offer(): Cue | null {
    return this.made.whole ? this.calls.cue : null
  }

  cues(): readonly Cue[] {
    if (this.out) {
      return this.afar ? [] : this.cue.all()
    }
    if (!this.made.whole || !this.berth.zoom.settles || this.ports.scene.flight.whole.away) {
      return []
    }
    const { x, y, half } = lies(this.seen, this.near)
    return [{ act: 'out', x, y: y - half - CUE.over, film: 'hullOut' }]
  }

  /* He can step out. The picture may still be closing in: it goes on behind him. */
  private get ready(): boolean {
    return this.made.whole && this.berth.near === 1 && !this.ports.scene.flight.whole.away
  }

  /* She lies there, and is seen from nearer than the flight's own picture shows anything. */
  private get near(): boolean {
    return this.berth.state === 'held' && this.made.whole && this.berth.zoom.z > 1 && this.ports.scene.flight.lens.all === 0
  }

  /* The picture is the station's own now. */
  get shows(): boolean {
    return this.out || this.near
  }

  /* The whole system comes into the picture while he is out there. */
  private get afar(): boolean {
    return this.out && this.ports.scene.flight.whole.away
  }

  /* So many notches of the wheel, more than 0 away from him: past all of the station it leads on to the whole system, and back again. True when it was the station's. */
  turn(notches: number): boolean {
    const { berth, ports: { scene: { flight: { whole } } } } = this
    if (berth.state !== 'held' || whole.away || notches === 0) {
      return false
    }
    if (this.wish === 'away') {
      this.wish = null
    }
    return this.station.turn(notches)
  }

  /* One view back toward him. */
  home(): void {
    const { whole } = this.ports.scene.flight
    if (whole.away) {
      whole.home()
    } else if (this.berth.state === 'held') {
      this.station.nears()
    }
  }

  /* He is on a world or out on a rock: she is not called from here. */
  rests(dt: number): void {
    this.calls.step(dt, false)
  }

  /* She lies at it, or is drawn to it: then her keys mean other things. */
  mind(dt: number): void {
    const { berth, ports: { scene, input } } = this
    const { pilot, system } = scene.flight
    /* At a rock that has her, the key is the rock's. */
    const bound = moored(system.anchors)
    if (this.yard !== null) {
      this.yard.clamp.held = berth.state === 'held'
      this.yard.step(dt, null)
    }
    this.station.wreck?.step(dt)
    this.station.keeper?.glows(dt, false)
    this.calls.step(dt, this.made.whole && !bound && berth.state === 'free')
    if (berth.state === 'free') {
      this.came = false
      this.leaving.away()
      /* A press is for what is in her reach at that moment, or for nothing. */
      const pressed = this.calls.lit && input.took(KEYS.hand[0])
      if (pressed) {
        pilot.send(this.calls.goal, input)
      }
      if (pilot.goal?.by === berth) {
        berth.wanted()
      }
      return
    }
    scene.lift(dt, 1)
    pilot.goal = null
    scene.hands = RESTING
    if (berth.state === 'drawn') {
      input.forget()
      return
    }
    if (berth.zoom.z > 1) {
      this.station.waits()
    }
    if (!this.came) {
      this.came = true
      this.ports.did('dock')
    }
    const clicked = input.click()
    if (input.took(KEYS.hand[0]) || (clicked && this.pointed())) {
      const { whole } = scene.flight
      this.wish = whole.away ? null : 'out'
      whole.home()
    } else if (this.leaving.step(dt, input)) {
      this.wish = 'away'
    } else if (this.leaving.share > 0 && this.wish === 'out') {
      /* A ring that fills takes back the step out that still waits. */
      this.wish = null
    }
    this.leaving.refuse(dt, input)
    this.follows()
  }

  private follows(): void {
    const { berth, wish, ports: { scene, input } } = this
    berth.hurries = wish === 'out'
    if (wish === 'out' && this.ready) {
      this.leave()
    } else if (wish === 'away' && berth.zoom.z > 1) {
      berth.zoom.home(false)
    } else if (wish === 'away') {
      this.wish = null
      berth.loose()
      scene.hands = input
    }
  }

  /* Whether the pointer is on the ship or on the hull, however small these still are. */
  private pointed(): boolean {
    const { input, scene } = this.ports
    const { lens, whole } = scene.flight
    if (whole.open) {
      return false
    }
    if (this.near) {
      const at = this.station.pointer
      return isOn(this.plan.dock, this.sheets.hull, at.x, at.y)
    }
    const { scale } = this.berth
    const [x, y] = [(input.mx - lens.px) / scale + this.plan.dock.x, (input.my - lens.py) / scale + this.plan.dock.y]
    return Math.hypot(input.mx - lens.px, input.my - lens.py) < this.plan.dock.len / 2 || isOn(this.plan.dock, this.sheets.hull, x, y)
  }


  leave(): void {
    this.wish = null
    this.out = true
    this.leaving.away()
    this.station.begin()
    this.ports.did('out')
  }

  private boards(): void {
    this.out = false
    /* Aboard she tends to him. */
    this.ports.scene.flight.needs.hurts.mend()
    this.lies()
    /* The flight stood still while he was out, and the picture may have closed in since. */
    this.ports.scene.flight.view(0, this.station.w, this.station.h)
    this.ports.input.forget()
    this.ports.renew()
  }

  /* The flight has the station where he sees it. */
  private lies(): void {
    const { eyes, w, h } = this.station
    this.berth.comes(eyes, w, h)
  }

  /* Out there he uses up her air as he does on the ground. With the whole system in the picture he stands still, and whatever he asks for brings it back to him. */
  step(dt: number): void {
    const { scene, input } = this.ports
    const { needs, ship, whole } = scene.flight
    needs.step(dt, 0, ship.field.near, this.station.faults?.harms.breath)
    scene.lift(dt, 0)
    if (this.afar) {
      if (!this.drew) {
        this.drew = true
        input.forget()
      }
      this.lies()
      scene.flight.view(dt, this.station.w, this.station.h)
      if (input.click() || backed(input)) {
        input.forget()
        whole.home()
      }
      return
    }
    this.drew = false
    this.station.step(dt)
  }

  fit(s: Screen): void {
    this.station.fit(s)
  }

  paint(s: Screen, nowS: number): void {
    const { scene } = this.ports
    this.yard?.paints(MAKES_MS)
    if (this.out && scene.flight.lens.all > 0) {
      scene.paint(s, nowS)
      return
    }
    this.station.paint(s, nowS)
    if (this.out) {
      scene.sill(s)
      this.station.over(s)
    } else {
      scene.inside(s)
    }
  }

  /* The ring of one who is leaving lies over her. */
  atop(s: Screen): void {
    const { x, y, half } = lies(this.seen, this.near)
    paintLeave(s, x, y, half, this.leaving.share, this.leaving.pulse)
  }

  /* Seen from the ship, before the worlds and behind her. */
  beside(s: Screen): void {
    const { berth, made, ports: { scene }, plan: { dock } } = this
    if (!made.whole) {
      const { ship } = scene.flight
      made.work(berth.away(ship.x, ship.y) < OFFERS.far ? HASTENS_MS : MAKES_MS)
      return
    }
    const { lens, t } = scene.flight
    const g = berth.size(lens.z)
    const off = lens.aside(berth.x, berth.y)
    const [X, Y] = [lens.x(berth.x) + off.x - dock.x * g, lens.y(berth.y) + off.y - dock.y * g]
    berth.known ||= scene.flight.camera.far === 1 && lens.all === 0 && X > 0 && Y > 0 && X < lens.w && Y < lens.h
    /* One she has not found is not given away by the view of the whole system. */
    berth.there = made.seen(t)
    const a = berth.there * (berth.known ? 1 : 1 - smooth(0, WHOLE.from, lens.all))
    if (a === 0) {
      return
    }
    this.standing.paint(s, X, Y, g, a)
    if (this.out) {
      this.station.him(s, X, Y, g)
    }
    this.calls.paint(s)
  }
}
