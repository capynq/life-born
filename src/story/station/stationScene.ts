import { clamp, mix } from '../base/math'
import { Dissolve } from '../base/dissolve'
import type { Into } from '../dash/dash.constants'
import { Screen } from '../base/screen'
import type { Input } from '../flight/input'
import type { Sheet } from '../globes/globeClient'
import { Afloat } from '../hurt/afloat'
import type { Hurts } from '../hurt/hurts'
import { OUTREACH } from '../flight/point/pointing.constants'
import { paintPointer } from '../paint/pointer'
import { paintPlaces } from '../flight/point/paintPlaces'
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
import { paintBeacons } from './faults/look/trail'
import { Hands, type Spot } from './hands'
import type { StationKept } from './kept'
import { Lying } from './loads/lying'
import { paintSmallLine } from './line/paintLine'
import type { Worn } from './line/find'
import { viewOf } from './line/held'
import { StationLine } from './line/stationLine'
import { Relay, type Nearby } from './relay/relay'
import { enlarge } from '../base/enlarge'
import { laySky, layWorld, worldR } from './view/beyond'
import { Eyes, seenAt } from './view/eyes'
import { paintFore } from './view/fore'
import { Loose } from './view/loose'
import { paintSmallPilot } from './view/pilotPose'
import { paintLamp, StationPaint, type Shown } from './view/paintStation'
import type { Laid } from './view/sheets'
import type { Faraway } from './view/faraway'
import { PLACE } from './berth.constants'
import { BEYOND, FADE_S, WALL } from './view/view.constants'
import type { YardView } from './view/yardView'
import type { Plan } from './plans/plan'
import { Solid } from './walk/solid'
import { StationZoom } from './zoom/stationZoom'
import { still, Walker, type Asked } from './walk/walker'
import { Led } from './weight/led'
import type { Yard } from './yard/yard'
import { WIDE } from './yard/yard.constants'

export interface StationPorts {
  input: Input
  calm: boolean
  kept: StationKept
  sheets: Laid
  /* The same, smaller. */
  far: Faraway | null
  /* A living yard, and how it is painted. */
  yard: Yard | null
  view: YardView | null
  /* How near it is seen, for her who lies there as well. */
  zoom?: StationZoom
  /* Paints the far sky on a whole picture, once. */
  sky(s: Screen): void
  /* The world below, `r` cells large. */
  world(r: number, nowS: number): Sheet | null
  /* His ship, lying at her clamp; X, Y is where the station's middle stands, `g` how large it is there. */
  ship(s: Screen, X: number, Y: number, g: number): void
  /* The stars about this one, the nearest first. */
  around(): readonly Nearby[]
  /* It costs him so much of his air. */
  airs?: (much: number) => void
  /* What blows leave on him. */
  hurts?: Hurts
  /* What has been set where it belongs; where on her sill that is to be seen comes back. */
  gives(load: Load): readonly Into[] | void
  /* What he wears; without it there is no line for him. */
  gear?: Worn
  /* An act the hints show was done. */
  did(act: 'line' | 'reel' | 'rod' | 'spring' | 'over' | 'take' | 'give' | 'scoop' | 'set' | 'weld' | 'stow' | 'aboard' | 'steer'): void
  /* He is back in her. */
  done(): void
}

/* How the tip hangs in the sail. */
const TIP_LIES = -0.9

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
  private readonly sheets: Laid
  private readonly paints: StationPaint
  private readonly sky = new Screen()
  private readonly whole = new Screen()
  private readonly half = new Screen()
  w = 720
  h = 450
  private skyDue = true
  /* The picture before one that came all at once. */
  private readonly fade = new Dissolve()
  private seenZ = 0
  /* He is out there; else it is seen from her. */
  private manned = true
  /* He has gone on while she leaves, and one is with him again. */
  private stays = false
  private fadeAt = -FADE_S
  private readonly feats = new Feats()
  readonly plan: Plan
  readonly relay: Relay | null
  /* What stirs about a dead one. */
  readonly wreck: Wreck | null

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
    this.paints = new StationPaint(this.sheets)
    this.fetcher = new Fetcher(plan, kept.spent)
    this.led = new Led(on)
    this.lying = new Lying(on, plan.loads, kept, this.carry, faults)
    this.lying.see(0)
    this.walker = new Walker(on, calm)
    ports.yard?.bears(this.walker)
    faults?.bears(this.walker)
    this.line = new StationLine({ walker: this.walker, input: ports.input, lying: this.lying, door: faults?.door ?? null, points: () => (ports.input.leads ? this.pointer : null), gear: ports.gear, rails: () => ports.yard?.home.breach.rails, calm, sees: (x, y, r) => this.eyes.sees(x, y, r, this.w, this.h), flames: () => ports.yard?.flames(this.walker, this.line.rescues) === true || faults?.flames(this.walker, this.line.shot.ready) === true, did: ports.did })
    this.eyes = new Eyes(plan, calm, ports.zoom, ports.yard?.home.breach)
    this.wreck = plan.kind === 'yard' ? null : new Wreck(plan.kind, calm)
    this.relay = plan.calls === undefined ? null : new Relay(plan.calls, kept, ports.around)
    const { walker, lying, carry, relay } = this
    this.afloat = new Afloat({ walker, line: this.line, lying, hurts: ports.hurts ?? null, calm, done: ports.done })
    this.errands = new Errands({ walker, line: this.line, lying, carry, relay, yard: ports.yard, faults, input: ports.input, habit: ports.gear?.habit, did: ports.did, done: ports.done }, plan)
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
    this.skyDue = true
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
    this.skyDue = true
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
    const { walker, hands, fetcher, loose, eyes, carry, line, ports, faults, errands } = this
    this.t += dt
    eyes.zoom.step(dt)
    ports.yard?.step(dt, walker.middle)
    this.wreck?.step(dt)
    faults?.step(dt, walker)
    const down = this.afloat.step(dt, fetcher.has)
    this.byHand.step(this.pointer, !fetcher.has && !down && ports.yard?.home.full(walker.middle) !== true)
    const { flame: hand } = this.byHand
    const burns = !down && faults !== null && !fetcher.has && !line.shot.goes && faults.works(dt, ports.input, walker, hand)
    const welds = burns || (!down && ports.yard?.works(dt, ports.input, this.pointer, { walker, saved: line.rescues, hand }) === true)
    const asked = down || welds ? still() : hands.read(dt, this.pointer, walker, this.lying.all)
    if (welds) {
      hands.pull = null
      line.stops(dt)
      if (burns || !ports.yard?.weld.busy) {
        walker.step(dt, still())
      }
    } else if (fetcher.has) {
      hands.pull = null
      line.stops(dt)
      walker.right(dt)
    } else if (down) {
      /* Neither his hands nor his line do anything, and nobody waits for him at her door. */
      hands.pull = null
      errands.goal = null
      line.stops(dt)
      walker.step(dt, still())
    } else {
      this.goes(dt, asked)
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
    this.paints.look(dt, walker, ports.input.byMouse && ports.input.seen ? this.pointer : null, ports.calm)
    this.open = clamp(this.open + (this.who.inside ? dt : -dt) * WALL.opens)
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
    const { eyes, w, h } = this
    if (this.skyDue || this.sky.w !== w || this.sky.h !== h) {
      this.skyDue = false
      this.sky.size(w, h, false)
      this.ports.sky(this.sky)
    }
    if (this.leaps) {
      this.fade.take(s)
      this.fadeAt = this.t
    }
    this.seenZ = eyes.z
    const left = eyes.left(w)
    const top = eyes.top(h)
    if (eyes.z < 1) {
      this.small(s, nowS)
    } else if (eyes.z === 1) {
      this.compose(s, -left, -top, nowS)
    } else {
      const { x, y } = { x: Math.floor(left), y: Math.floor(top) }
      const t = eyes.z >= 1.999 ? this.half : this.whole
      t.size(t === this.half ? Math.ceil(w / 2) + 2 : w, t === this.half ? Math.ceil(h / 2) + 2 : h, false)
      this.compose(t, -x, -y, nowS)
      enlarge(s, t, left - x, top - y, eyes.z)
    }
    this.fade.over(s, 1 - (this.t - this.fadeAt) / FADE_S)
  }

  /* For eyes that want less motion each nearness comes at a stroke; and the rooms are not seen from farther than their own cells. */
  private get leaps(): boolean {
    const { eyes: { z }, seenZ, open, ports: { calm } } = this
    return calm ? z !== seenZ : this.manned && open > 0 && seenZ > 0 && z < 1 !== seenZ < 1
  }

  private compose(s: Screen, X: number, Y: number, nowS: number): void {
    const { eyes, ports, paints } = this
    const { gone } = eyes
    laySky(s, this.sky, gone.x, gone.y)
    layWorld(s, ports.world(BEYOND.r, nowS), X, Y, gone.x, gone.y)
    const { ports: { view } } = this
    view?.behind(s, X, Y, 1)
    this.wreck?.behind(s, X, Y, 1)
    if (!this.manned) {
      this.empty(s, X, Y)
      return
    }
    const { shown } = this
    paints.paint(s, X, Y, view === null ? this.open : 0, shown)
    if (this.open > 0) {
      this.relay?.within(s, X, Y, this.open, this.sheets, { t: this.t, calm: ports.calm })
    }
    ports.ship(s, X, Y, 1)
    view?.over(s, X, Y, 1, this.walker.middle)
    if (view === null) {
      this.lights(s, X, Y)
    }
    paintFore(s, X, Y, shown)
    view?.hand(s, X, Y, this.walker.middle, this.walker.left)
  }

  /* As the flight's own picture has it. */
  private empty(s: Screen, X: number, Y: number): void {
    const { sheets, ports: { view, ship } } = this
    sheets.lay(s, X, Y, 0)
    if (view === null) {
      this.lights(s, X, Y)
    }
    view?.over(s, X, Y, 1, null)
    view?.before(s)
    ship(s, X, Y, 1)
  }

  /* All of it smaller, painted as it is seen; its world keeps its place under her. */
  private small(s: Screen, nowS: number): void {
    const { eyes, eyes: { gone, z, zoom }, ports, ports: { view, far, calm }, plan: { dock, lamp: at }, relay, t, w, h } = this
    const [X, Y] = [-Math.round(eyes.x * z - w / 2), -Math.round(eyes.y * z - h / 2)]
    const close = StationZoom.close(z, zoom.least)
    laySky(s, this.sky, gone.x * close, gone.y * close)
    const r = worldR(close)
    const [wx, wy] = [dock.x * z + mix(PLACE.x * -r - BEYOND.x, -dock.x, close), dock.y * z + mix(PLACE.y * -r - BEYOND.y, -dock.y, close)]
    layWorld(s, ports.world(r, nowS), X + Math.round(wx), Y + Math.round(wy), gone.x * close, gone.y * close, r)
    view?.behind(s, X, Y, z)
    this.wreck?.behind(s, X, Y, z)
    far?.paint(s, X, Y, z, 1)
    if (view === null) {
      far?.lamp(s, X, Y, z, 1, { t, calm, at })
      paintBeacons(s, X, Y, this.faults, { g: z, a: 1 })
      relay?.paint(s, X, Y, z, 1, { t, calm })
      this.wreck?.over(s, X, Y, z)
    }
    ports.ship(s, X, Y, z)
    view?.over(s, X, Y, z, null)
    this.him(s, X, Y, z)
    view?.before(s)
  }

  /* He himself, as small as all of it. */
  him(s: Screen, X: number, Y: number, z: number): void {
    paintSmallPilot(s, this.walker, X, Y, z)
    paintSmallLine(s, X, Y, z, this.line)
  }

  /* What shines of itself. X, Y is where the station's middle stands. */
  lights(s: Screen, X: number, Y: number): void {
    const { plan: { lamp }, relay, t, ports: { calm } } = this
    paintLamp(s, X + lamp.x, Y + lamp.y, { t, calm, burns: this.faults?.unease.lamps ?? 1 })
    paintBeacons(s, X, Y, this.faults, { g: 1, a: 1 })
    relay?.paint(s, X, Y, 1, 1, { t, calm })
    this.wreck?.over(s, X, Y, 1)
    if (relay !== null && relay.wants !== null) {
      for (const { x, y } of [relay.wants, this.tip ?? relay.wants]) {
        relay.glint(s, X + x, Y + y, { t, calm })
      }
    }
  }

  /* Where the tip of the rod is: where it was caught, or with him. */
  private get tip(): Spot | null {
    const { carry, lying } = this
    return [...lying.all, ...carry.behind, ...(carry.going === null ? [] : [carry.going])].find((k) => k.load === 'tip') ?? null
  }

  private get shown(): Shown {
    const { walker, loose, carry, fetcher, led, hands, line, t, ports } = this
    const lying: Shown['lying'][number][] = []
    for (const { load, x, y, rests } of this.lying.all) {
      if (load !== 'small') {
        lying.push({ is: load, x, y, turn: load === 'chart' || rests === true ? 0 : load === 'tip' ? TIP_LIES : Math.sin(t * 0.13 + x) * 0.6 })
      }
    }
    return { walker, loose, carry, fetcher, led, hands, line, lying, small: carry.has('small') ? null : ports.kept.small, faults: this.faults, housed: ports.view === null ? 0 : this.open, t, calm: ports.calm }
  }

  /* What lies over her sill too: the light of what went into her, and the pointer. */
  over(s: Screen): void {
    if (this.manned) {
      this.afloat.paint(s)
    }
    const { plan: { dock }, ports: { input } } = this
    this.gifts.paint(s, this.onPicture(dock.x, dock.y))
    const { byHand, errands, line, eyes, faults, yard } = this
    if (this.manned && !input.mouse && eyes.z >= 1) {
      const all = errands.takers.map((k) => ({ ...k, ...this.onPicture(k.x, k.y) }))
      const { place } = byHand
      const on = place === null ? null : this.onPicture(place.x, place.y)
      paintPlaces(s, all, on === null ? null : (all.find((k) => k.x === on.x && k.y === on.y) ?? on), this.t, eyes.z)
    }
    if (input.seen) {
      const far = byHand.now === null ? line.free && line.aim.beyond : byHand.now.far
      const burns = (faults?.torch.flame ?? yard?.weld.flame ?? null) !== null
      paintPointer(s, input.mx, input.my, input.held || input.grips, input.shows * (far ? OUTREACH.cross : 1), byHand.kind(burns))
    }
  }
}
