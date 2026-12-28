import { clamp } from '../base/math'
import type { Screen } from '../base/screen'
import { Afloat } from '../hurt/afloat'
import type { Scene } from '../play/scene'
import { Wreck } from './alive/wreck'
import { ByHand } from './loads/byHand'
import { Carry } from './loads/carry'
import type { Load } from './loads/carry.constants'
import { Errands } from './loads/errands'
import { Gifts } from './loads/gift'
import { Fetcher } from './drone'
import { Feats } from './feats'
import { Faults } from './faults/faults'
import { Keeper } from './keeper/keeper'
import { Hands, type Spot } from './hands'
import { Lying } from './loads/lying'
import { viewOf } from './line/held'
import { StationLine } from './line/stationLine'
import { Relay } from './relay/relay'
import { Eyes, seenAt } from './view/eyes'
import { Loose } from './view/loose'
import type { Laid } from './view/sheets'
import type { StationPorts } from './scene/ports'
import { ScenePaint } from './scene/picture'
import { WALL } from './view/view.constants'
import type { Plan } from './plans/plan'
import { Solid } from './walk/solid'
import { still, Walker, type Asked } from './walk/walker'
import { Led } from './weight/led'
import type { Yard } from './yard/yard'
import { WIDE } from './yard/yard.constants'

/* On foot about a station, with next to no weight. */
export class StationScene implements Scene {
  readonly walker: Walker
  readonly eyes: Eyes
  readonly hands: Hands
  readonly loose: Loose
  readonly carry: Carry
  readonly gifts = new Gifts()
  readonly afloat: Afloat
  readonly fetcher: Fetcher
  readonly led: Led
  readonly lying: Lying
  readonly line: StationLine
  /* How far the wall towards us is open. */
  open = 0
  t = 0
  /* The living yard he is on, if it is one. */
  get yard(): Yard | null {
    return this.ports.yard
  }

  readonly errands: Errands
  readonly byHand: ByHand
  /* What is wrong with it, if it is a dead one. */
  readonly faults: Faults | null
  readonly sheets: Laid
  private readonly picture: ScenePaint
  w = 720
  h = 450
  /* He is out there; else it is seen from her. */
  manned = true
  /* He has gone on while she leaves, and one is with him again. */
  private stays = false
  private readonly feats = new Feats()
  readonly plan: Plan
  readonly relay: Relay | null
  /* What stirs about a dead one. */
  readonly wreck: Wreck | null

  /* The old one that keeps a dead one. */
  readonly keeper: Keeper | null

  constructor(private readonly ports: StationPorts) {
    const { kept, calm } = ports
    this.faults = kept.broken === undefined ? null : new Faults(ports.sheets, { kept: kept.broken, got: kept.got, calm, airs: ports.airs, hurts: ports.hurts, did: ports.did })
    this.sheets = this.faults?.laid ?? ports.sheets
    const { faults, sheets: { plan } } = this
    const on = Solid.of(plan)
    this.plan = plan
    this.loose = new Loose(on, plan, ({ x, y, r }) => faults?.motes.puff({ x, y: y + r }, r, 6))
    this.carry = new Carry(on)
    this.hands = new Hands(ports.input)
    this.fetcher = new Fetcher(plan, kept.spent)
    this.led = new Led(on)
    this.lying = new Lying(on, plan.loads, kept, this.carry, faults)
    this.lying.see(0)
    this.walker = new Walker(on, calm)
    ports.yard?.bears(this.walker)
    faults?.bears(this.walker)
    this.line = new StationLine({ walker: this.walker, input: ports.input, lying: this.lying, door: faults?.door ?? null, points: () => (ports.input.leads ? this.pointer : null), gear: ports.gear, rails: () => ports.yard?.home.breach.rails, calm, sees: (x, y, r) => this.eyes.sees(x, y, r, this.w, this.h), flames: () => ports.yard?.flames(this.walker, this.line.rescues) === true || faults?.flames(this.walker, this.line.shot.ready) === true || this.keeper?.ways?.armed === true, prey: () => this.keeper?.ways?.prey ?? null, trips: (from) => this.keeper?.ways?.trips(from), did: ports.did })
    this.eyes = new Eyes(plan, calm, ports.zoom, ports.yard?.home.breach)
    this.wreck = plan.kind === 'yard' ? null : new Wreck(plan.kind, calm)
    this.relay = plan.calls === undefined ? null : new Relay(plan.calls, kept, ports.around)
    const { walker, lying, carry, relay } = this
    this.afloat = new Afloat({ walker, line: this.line, lying, hurts: ports.hurts ?? null, calm, done: ports.done })
    this.keeper = kept.guard === undefined || plan.kind === 'yard' ? null : new Keeper({ kept: kept.guard, seed: kept.broken?.seed ?? kept.seed ?? 0, plan, walker, faults, hurts: ports.hurts ?? null, calm, gear: ports.gear })
    this.picture = new ScenePaint(this, ports)
    this.errands = new Errands({ walker, keeper: this.keeper, line: this.line, lying, carry, relay, yard: ports.yard, faults, input: ports.input, habit: ports.gear?.habit, did: ports.did, done: ports.done }, plan)
    const { errands } = this
    this.byHand = new ByHand({ input: ports.input, walker, gear: ports.gear, under: (at) => errands.under(at), does: (what, at) => errands.does(what, at) })
  }

  /* He steps out of her onto the clamp. */
  begin(): void {
    this.faults?.begins()
    this.walker.start()
    this.walker.left = false
    this.manned = true
    this.eyes.begin(this.who, this.w, this.h)
    this.stays = false
    this.open = 0
    this.picture.skyDue = true
    this.errands.goal = null
    this.line.rest()
    this.hands.forget()
  }

  /* It is seen as by him who is about to step out of her, and he is not there. */
  waits(): void {
    const { dock } = this.plan
    this.manned = false
    this.open = 0
    this.eyes.begin({ ...seenAt(dock), inside: false, lost: false }, this.w, this.h)
  }

  /* So many notches of the wheel, more than 0 away from him; false when all of it is seen and there is no farther here. */
  turn(notches: number): boolean {
    const { eyes: { zoom, between } } = this
    const inside = this.manned && this.walker.inside
    if (notches > 0 && zoom.whole(inside)) {
      if (!between) {
        zoom.leads(inside)
      }
      return between
    }
    zoom.turn(notches, inside)
    return true
  }

  /* Back to where he is seen from by himself. */
  nears(): void {
    this.eyes.zoom.home(this.manned && this.walker.inside)
  }

  fit(s: Screen): void {
    this.w = s.w
    this.h = s.h
    this.picture.skyDue = true
  }

  private get who(): { x: number; y: number; inside: boolean; lost: boolean } {
    const { walker } = this
    const view = viewOf(this.line.held, walker)
    return { ...(view ?? walker.middle), inside: walker.inside && !this.fetcher.has, lost: view !== null || walker.body.mode === 'lost' }
  }

  /* Where the pointer stands on the station. */
  get pointer(): Spot {
    const { eyes, w, h, ports: { input } } = this
    return { x: eyes.left(w) + input.mx / eyes.z, y: eyes.top(h) + input.my / eyes.z }
  }

  /* The cell of the picture a place of the station stands on. */
  onPicture(x: number, y: number): Spot {
    const { eyes, w, h } = this
    return { x: (x - eyes.left(w)) * eyes.z, y: (y - eyes.top(h)) * eyes.z }
  }

  step(dt: number): void {
    const { walker, hands, fetcher, loose, eyes, carry, line, ports, faults } = this
    this.t += dt
    eyes.zoom.step(dt)
    ports.yard?.step(dt, walker.middle)
    this.wreck?.step(dt)
    faults?.step(dt, walker)
    this.keeper?.glows(dt, true)
    const down = this.afloat.step(dt, fetcher.has || this.keeper?.has === true)
    const free = !fetcher.has && !down
    /* Held by the old one, or behind a thing of its house, he does nothing else. */
    const kept = this.keeper?.step(dt, ports.input, free, this.pointer) === true
    const able = free && !kept && this.keeper?.ways?.busy !== true
    this.byHand.step(this.pointer, able && ports.yard?.home.full(walker.middle) !== true)
    const { burns, welds } = this.flames(dt, able)
    const asked = down || welds || kept ? still() : hands.read(dt, this.pointer, walker, this.lying.all)
    const by = kept ? 'kept' : welds ? (burns || !ports.yard?.weld.busy ? 'burns' : 'welds') : fetcher.has ? 'fetched' : down ? 'down' : null
    if (by === null) {
      this.goes(dt, asked)
    } else {
      this.rests(dt, by)
    }
    line.after(dt)
    this.fetch(dt, asked)
    const feat = welds ? null : this.feats.step(walker)
    if (feat !== null) {
      ports.did(feat)
    }
    loose.step(dt, { ...walker.middle, vx: walker.body.vx, vy: walker.body.vy })
    const { x, y } = walker.middle
    const given = carry.step(dt, x, y)
    if (given !== null) {
      this.give(given)
    }
    this.gifts.step(dt)
    this.lying.see(this.t)
    this.relay?.step(dt)
    eyes.step(dt, this.who, this.w, this.h, this.farewell(asked))
    this.picture.look(dt, walker, ports.input.byMouse && ports.input.seen ? this.pointer : null)
    this.open = clamp(this.open + (this.who.inside ? dt : -dt) * WALL.opens)
  }

  /* His flame, at what is torn or at the yard. Before his line has let go of him he has no hand for it. */
  private flames(dt: number, able: boolean): { burns: boolean; welds: boolean } {
    const { walker, line, faults, byHand: { flame: hand }, ports: { input, yard } } = this
    const burns = able && !line.shot.goes && faults?.works(dt, input, walker, hand) === true
    return { burns, welds: burns || (able && yard?.works(dt, input, this.pointer, { walker, saved: line.rescues, hand }) === true) }
  }

  /* Something else has him, and neither his hands nor his line do anything: the old one, his flame, what fetches him, or that he is out of himself. */
  private rests(dt: number, by: 'kept' | 'burns' | 'welds' | 'fetched' | 'down'): void {
    const { hands, errands, line, walker } = this
    hands.pull = null
    line.stops(dt)
    if (by === 'kept' || by === 'down') {
      /* Nobody waits for him at her door. */
      errands.goal = null
    }
    if (by === 'fetched') {
      walker.right(dt)
    } else if (by === 'burns' || by === 'down') {
      walker.step(dt, still())
    }
  }

  /* On his line the keys are the line's. */
  private goes(dt: number, asked: Asked): void {
    const { line, walker, hands, errands } = this
    if (line.before(dt, asked)) {
      hands.pull = null
      walker.step(dt, still())
      return
    }
    errands.step(asked, hands.clicked)
    this.byHand.acts()
    walker.step(dt, asked)
  }

  /* She leaves, and he stands and looks: then one sees all of it. */
  private farewell({ side, spring, up }: Asked): Spot | null {
    const leaving = this.ports.yard?.leaving ?? null
    if (leaving === null || leaving.t === null) {
      this.stays = false
      return null
    }
    this.stays ||= side !== 0 || spring || up !== 0 || this.walker.bound
    return this.stays || leaving.t < WIDE.after || !leaving.ready ? null : leaving.eyes
  }

  private fetch(dt: number, asked: Asked): void {
    const { fetcher, led, walker, ports: { kept, did } } = this
    const { homeward } = this.errands
    const home = fetcher.to(walker, homeward)
    if (!fetcher.has) {
      led.rest()
    } else if (led.step(dt, asked, home)) {
      fetcher.turns(walker.body, led.at ?? home)
      did('steer')
    }
    const to = led.at ?? home
    if (!fetcher.step(dt, walker.body, this.line.saves ? 0 : walker.lostS, to, homeward && walker.body.mode === 'stand')) {
      return
    }
    walker.put(to.x, to.y)
    this.errands.onward()
    walker.turn = 0
    if (!kept.spent) {
      kept.spent = true
      kept.small = { x: clamp(fetcher.x, to.x - 14, to.x + 14), y: to.y - 5 }
      fetcher.lamp = 0
      fetcher.hook = true
      Object.assign(fetcher, fetcher.home)
    }
  }

  private give(load: Load): void {
    const { kept, gives, did } = this.ports
    if (load === 'cell') {
      this.faults?.cells.seated()
      return
    }
    kept.got.push(load)
    if (load === 'small') {
      kept.small = null
    }
    did(load === 'tip' ? 'rod' : 'stow')
    this.gifts.goes(load, gives(load) ?? [])
  }

  paint(s: Screen, nowS: number): void {
    this.picture.paint(s, nowS)
  }

  /* He himself, as small as all of it. */
  him(s: Screen, X: number, Y: number, z: number): void {
    this.picture.him(s, X, Y, z)
  }

  /* What shines of itself. X, Y is where the station's middle stands. */
  lights(s: Screen, X: number, Y: number): void {
    this.picture.lights(s, X, Y)
  }

  /* What lies over her sill too. */
  over(s: Screen): void {
    this.picture.over(s)
  }
}
