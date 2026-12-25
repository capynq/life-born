import { clamp } from '../base/math'
import { Dissolve } from '../base/dissolve'
import { Screen } from '../base/screen'
import type { Input } from '../flight/input'
import type { Sheet } from '../globes/globeClient'
import { paintPointer } from '../paint/pointer'
import type { Scene } from '../play/scene'
import { Carry } from './loads/carry'
import { ARM, type Load } from './loads/carry.constants'
import { Fetcher } from './drone'
import { Feats } from './feats'
import { Hands, type Spot } from './hands'
import type { StationKept } from './kept'
import { Lying } from './loads/lying'
import { enlarge } from './view/enlarge'
import { laySky, layWorld } from './view/beyond'
import { Eyes } from './view/eyes'
import { paintFore } from './view/fore'
import { Loose } from './view/loose'
import { paintLamp, StationPaint, type Shown } from './view/paintStation'
import type { Sheets } from './view/sheets'
import { BEYOND, EYES, FADE_S, WALL } from './view/view.constants'
import { standAt } from './walk/roads'
import { DOCK } from './walk/walk.constants'
import { Walker } from './walk/walker'

export interface StationPorts {
  input: Input
  calm: boolean
  kept: StationKept
  sheets: Sheets
  /* Paints the far sky on a whole picture, once. */
  sky(s: Screen): void
  /* The world below, `r` cells large. */
  world(r: number, nowS: number): Sheet | null
  /* His ship, lying at her clamp; X, Y is where the station's middle stands. */
  ship(s: Screen, X: number, Y: number): void
  /* What has been set into her. */
  gives(load: Load): void
  /* An act the hints show was done. */
  did(act: 'spring' | 'over' | 'take' | 'stow' | 'aboard'): void
  /* He is back in her. */
  done(): void
}

const WAY_OUT = { x: -90, y: -12 }
const near = (a: Spot, b: Spot, r: number): boolean => Math.hypot(a.x - b.x, a.y - b.y) < r

/* On foot about a dark station, with next to no weight. */
export class StationScene implements Scene {
  readonly walker: Walker
  readonly eyes: Eyes
  readonly hands: Hands
  readonly loose = new Loose()
  readonly carry = new Carry()
  readonly fetcher: Fetcher
  readonly lying: Lying
  /* How far the wall towards us is open. */
  open = 0
  t = 0
  /* What he goes to do. */
  errand: Load | 'ship' | null = null
  private readonly paints: StationPaint
  private readonly sky = new Screen()
  private readonly whole = new Screen()
  private readonly half = new Screen()
  private w = 720
  private h = 450
  private skyDue = true
  /* The picture before one that came all at once. */
  private readonly fade = new Dissolve()
  private seenZ = 0
  private fadeAt = -FADE_S
  private readonly feats = new Feats()

  constructor(private readonly ports: StationPorts) {
    this.hands = new Hands(ports.input)
    this.paints = new StationPaint(ports.sheets)
    this.fetcher = new Fetcher(ports.kept.spent)
    this.lying = new Lying(ports.kept, this.carry)
    this.lying.see(0)
    this.walker = new Walker(ports.calm)
    this.eyes = new Eyes(ports.calm)
  }

  /* He steps out of her onto the clamp. */
  begin(): void {
    this.walker.put(DOCK.out, -17)
    this.walker.left = false
    this.eyes.begin(this.who)
    this.open = 0
    this.skyDue = true
    this.errand = null
    this.hands.forget()
  }

  fit(s: Screen): void {
    this.w = s.w
    this.h = s.h
    this.skyDue = true
  }

  private get who(): { x: number; y: number; inside: boolean; lost: boolean } {
    const { walker } = this
    return { ...walker.middle, inside: walker.inside && !this.fetcher.has, lost: walker.body.mode === 'lost' }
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
    const { walker, hands, fetcher, loose, eyes, carry, ports } = this
    this.t += dt
    const asked = hands.read(dt, this.pointer, walker)
    if (fetcher.has) {
      hands.pull = null
      walker.right(dt)
    } else {
      this.act(asked.side !== 0 || asked.spring || asked.drawn !== null)
      walker.step(dt, asked)
    }
    this.fetch(dt)
    const feat = this.feats.step(walker)
    if (feat !== null) {
      ports.did(feat)
    }
    loose.step(dt, { ...walker.middle, vx: walker.body.vx, vy: walker.body.vy })
    const { x, y } = walker.middle
    const given = carry.step(dt, x, y)
    if (given !== null) {
      this.give(given)
    }
    this.lying.see(this.t)
    eyes.step(dt, this.who, this.w, this.h)
    this.paints.look(dt, walker, ports.input.byMouse && ports.input.seen ? this.pointer : null)
    this.open = clamp(this.open + (this.who.inside ? dt : -dt) * WALL.opens)
  }

  private fetch(dt: number): void {
    const { fetcher, walker, ports: { kept } } = this
    const { stood } = walker
    const to = walker.fits(stood.x, stood.y) && stood.x < -76 ? stood : stood.y < -34 ? stood : WAY_OUT
    if (!fetcher.step(dt, walker.body, walker.lostS, to)) {
      return
    }
    walker.put(to.x, to.y)
    walker.turn = 0
    if (!kept.spent) {
      kept.spent = true
      kept.small = { x: clamp(fetcher.x, to.x - 14, to.x + 14), y: to.y - 5 }
      fetcher.lamp = 0
      fetcher.hook = true
      Object.assign(fetcher, fetcher.home)
    }
  }

  /* What his hand can reach now: a thing that lies there, or his ship. */
  get reach(): Load | 'ship' | null {
    return this.lying.near(this.walker.middle, ARM.reach)?.load ?? (this.byShip ? 'ship' : null)
  }

  private get byShip(): boolean {
    const m = this.walker.middle
    return Math.abs(m.x - DOCK.x) < ARM.ship + 14 && Math.abs(m.y - DOCK.y) < 60 && this.walker.body.mode !== 'lost'
  }

  /* He is where he was sent for something: at that thing itself, whatever else lies nearer to him. */
  private there(what: Load | 'ship'): boolean {
    return what === 'ship' ? this.byShip : this.lying.all.some((k) => k.load === what && near(k, this.walker.middle, ARM.reach))
  }

  private act(moved: boolean): void {
    const { input } = this.ports
    const { clicked } = this.hands
    if (moved) {
      this.errand = null
    }
    if (clicked !== null) {
      this.point(clicked)
    }
    const { reach } = this
    if (input.took('KeyE') && reach !== null) {
      this.does(reach)
    }
    if (this.errand !== null && this.there(this.errand)) {
      const what = this.errand
      this.errand = null
      this.walker.stop()
      this.does(what)
    }
  }

  private point(at: Spot): void {
    const thing = this.lying.all.find((k) => near(k, at, k.load === 'chart' ? 14 : 11))
    const ship = Math.abs(at.x - DOCK.x) < 24 && Math.abs(at.y - DOCK.y) < 46
    this.errand = thing?.load ?? (ship ? 'ship' : null)
    if (ship && thing === undefined) {
      this.walker.go(DOCK.out - 6, -17)
    } else {
      const to = thing === undefined ? standAt(this.walker.ground, at.x, at.y, this.walker.inside) : at
      if (to !== null) {
        this.walker.go(to.x, to.y)
      }
    }
  }

  private does(what: Load | 'ship'): void {
    const { did, done } = this.ports
    const { carry } = this
    if (what === 'ship') {
      if (!carry.set()) {
        this.walker.stop()
        did('aboard')
        done()
      }
      return
    }
    const thing = this.lying.all.find((k) => k.load === what)
    if (thing === undefined) {
      return
    }
    carry.take(what, thing.x, thing.y, 0)
    this.lying.see(this.t)
    did('take')
  }

  private give(load: Load): void {
    const { kept, gives, did } = this.ports
    kept.got.push(load)
    if (load === 'small') {
      kept.small = null
    }
    did('stow')
    gives(load)
  }

  paint(s: Screen, nowS: number): void {
    const { eyes, w, h } = this
    if (this.skyDue || this.sky.w !== w || this.sky.h !== h) {
      this.skyDue = false
      this.sky.size(w, h, false)
      this.ports.sky(this.sky)
    }
    if (this.ports.calm && eyes.z !== this.seenZ) {
      this.fade.take(s)
      this.fadeAt = this.t
      this.seenZ = eyes.z
    }
    const left = eyes.left(w)
    const top = eyes.top(h)
    if (eyes.z === 1) {
      this.compose(s, -left, -top, nowS)
    } else {
      const { x, y } = { x: Math.floor(left), y: Math.floor(top) }
      const t = eyes.z >= 1.999 ? this.half : this.whole
      t.size(t === this.half ? Math.ceil(w / 2) + 2 : w, t === this.half ? Math.ceil(h / 2) + 2 : h, false)
      this.compose(t, -x, -y, nowS)
      enlarge(s, t, left - x, top - y, eyes.z)
    }
    if (this.ports.calm) {
      this.fade.over(s, 1 - (this.t - this.fadeAt) / FADE_S)
    }
  }

  private compose(s: Screen, X: number, Y: number, nowS: number): void {
    const { eyes, ports, paints } = this
    laySky(s, this.sky, eyes.x, eyes.y)
    layWorld(s, ports.world(BEYOND.r, nowS), X, Y, eyes.x - EYES.x, eyes.y - EYES.y)
    const shown = this.shown
    paints.paint(s, X, Y, this.open, shown)
    ports.ship(s, X, Y)
    paintLamp(s, X, Y, this.t, ports.calm)
    paintFore(s, X, Y, shown)
  }

  private get shown(): Shown {
    const { walker, loose, carry, fetcher, hands, t, ports } = this
    const lying: Shown['lying'][number][] = []
    for (const { load, x, y } of this.lying.all) {
      if (load !== 'small') {
        lying.push({ is: load, x, y, turn: load === 'chart' ? 0 : Math.sin(t * 0.13 + x) * 0.6 })
      }
    }
    return { walker, loose, carry, fetcher, hands, lying, small: carry.has('small') ? null : ports.kept.small, t, calm: ports.calm }
  }

  pointerOn(s: Screen): void {
    const { input } = this.ports
    if (input.seen) {
      paintPointer(s, input.mx, input.my, input.held)
    }
  }
}
