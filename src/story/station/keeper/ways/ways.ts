import { clamp } from '../../../base/math'
import type { Input } from '../../../flight/input'
import { KEYS } from '../../../flight/keys.constants'
import { LINE } from '../../../line/line.constants'
import type { Tells } from '../../../hints/cue'
import { ROD, SEEK } from '../../../rod/rod.constants'
import type { GuardKept } from '../../kept'
import type { Worn } from '../../line/find'
import { inRoom, type Room, type Spot } from '../../plans/plan'
import type { Walker } from '../../walk/walker'
import type { Home } from '../homes.constants'
import { HEAD_AT } from '../look/body.constants'
import { TOUCH } from '../keeper.constants'
import type { Mind } from '../mind'
import type { Noise } from '../noise'
import { Bottle } from './bottle'
import { BOTTLE, BREAKER, CLINKS, DARKNESS, DOWN, PICKS, SPARK, THROWN, THROWS } from './ways.constants'

interface Of {
  home: Home
  kept: GuardKept
  walker: Walker
  mind: Mind
  noise: Noise
  room: Room
  gear?: Worn
}

/* What his hand could do here about the old one. */
export type Way = 'bottle' | 'breaker'

/* The ways past it: a bottle that draws it off, the breaker that makes all dark for both, the spark rod, and his line. */
export class Ways {
  readonly bottle: Bottle
  /* The breaker is down, and since when. */
  dark = false
  darkS = Infinity
  /* How much of a spark is in his rod, and how long ago the last one was and where it went from. */
  charge = 1
  boltS = Infinity
  readonly from: Spot = { x: 0, y: 0 }
  /* Where the bottle would go. */
  readonly to: Spot = { x: 0, y: 0 }
  /* His hand has the bottle in this step, and nothing else. */
  busy = false
  private fizzedS = Infinity
  /* How long ago he threw the bottle; and he is behind a thing, where he has no room for the rod. */
  private thrownS = Infinity
  private hidden = false
  /* It hunts no more: there is nothing to get past. */
  private rests = false
  /* It has heard the bottle once too often, and goes to pick it up. */
  private fetches = false

  constructor(private readonly of: Of) {
    this.bottle = new Bottle(of.walker.on, of.home.bottle)
    this.bottle.gone = of.kept.keeps === true
  }

  /* What his key does now has to do with the old one, and with nothing else. */
  get armed(): boolean {
    return this.bottle.his || this.sparks
  }

  /* What the tool's key is for just now, as the line of keys shows it; null when it is not about the old one. */
  get tool(): Tells['gear'] | null {
    return this.bottle.his || this.thrownS < THROWN.tells ? THROWS : this.rod && !this.hidden ? { chosen: ROD, charge: { full: this.charge } } : null
  }

  /* He has his rod out: he wears one, and the old one is near enough for it. */
  get rod(): boolean {
    const { gear, mind, walker: { middle } } = this.of
    return !this.rests && gear?.wears(ROD) === true && this.together && Math.hypot(mind.x - middle.x, mind.shoulder.y - middle.y) < SEEK.reach
  }

  /* There is a spark in it, and the old one stands. */
  get sparks(): boolean {
    return this.charge >= 1 && this.stood && this.rod && !this.hidden
  }

  /* What a hook would find of it: nothing while it lies, and a while after he drew it over. */
  get prey(): Spot | null {
    const { mind } = this.of
    return !this.rests && mind.steadyS <= 0 && this.stood && this.together ? mind.shoulder : null
  }

  private get stood(): boolean {
    const { does } = this.of.mind
    return does !== 'down' && does !== 'bears'
  }

  private get together(): boolean {
    const { room, walker: { inside, middle: { x, y } } } = this.of
    return inside && inRoom(room, Math.floor(x), Math.floor(y))
  }

  /* `may`: he has his hands for it, though he may be hidden; `at`: where the pointer is. */
  step(dt: number, input: Input, at: Spot, { may, hidden, rests, airless }: { may: boolean; hidden: boolean; rests: boolean; airless: boolean }): void {
    const { bottle, of: { walker, noise, mind, home } } = this
    this.boltS += dt
    this.darkS += dt
    this.fizzedS += dt
    this.thrownS += dt
    this.hidden = hidden
    this.rests = rests
    this.charge = Math.min(1, this.charge + dt / SPARK.fillsS)
    bottle.step(dt, (spot, reach) => noise.makes(spot, airless ? reach * CLINKS.bare : reach, true), (x, y) => mind.does !== 'down' && Math.abs(x - mind.x) < TOUCH.wide && home.floor - y < TOUCH.high)
    this.busy = may && walker.inside && bottle.his
    if (!may || !walker.inside) {
      bottle.drops()
      return
    }
    if (bottle.his) {
      const { middle } = walker
      const left = input.leads ? at.x < middle.x : walker.left
      bottle.bears(middle, left)
      Object.assign(this.to, input.leads ? { x: at.x, y: at.y } : { x: bottle.x + (left ? -THROWN.bare : THROWN.bare), y: bottle.y + THROWN.up * THROWN.bare })
      if ([input.took(KEYS.tool[0]), !input.mouse && input.grip()].includes(true)) {
        walker.left = left
        bottle.throwTo(this.to)
        this.thrownS = 0
      }
    } else if (this.sparks && input.took(KEYS.tool[0])) {
      this.cracks()
    } else if (!hidden && this.rod && this.of.gear?.wears(LINE) === false && input.took(KEYS.tool[0])) {
      this.fizzedS = 0
    }
  }

  /* Of a spark that was not full yet. */
  get fizz(): number {
    return Math.max(0, 1 - this.fizzedS / SPARK.fizzS)
  }

  /* A spark leaps from his rod to it. */
  private cracks(): void {
    const { walker, mind } = this.of
    const { x, y } = walker.middle
    walker.left = mind.x < x
    this.charge = 0
    this.boltS = 0
    Object.assign(this.from, { x: x + (walker.left ? -SPARK.from : SPARK.from), y: y - 4 })
    mind.falls('shock', 0)
  }

  /* His hook is in it, and pulls it off its feet towards him. */
  trips(from: Spot): void {
    const { mind } = this.of
    mind.falls('trip', from.x < mind.x ? -1 : 1)
  }

  /* It heard the bottle, once each time it is thrown. */
  heard(): void {
    const { bottle, of: { kept } } = this
    if (bottle.fresh) {
      bottle.fresh = false
      kept.thrown = (kept.thrown ?? 0) + 1
      this.fetches = kept.thrown >= PICKS.after
    }
  }

  /* After it has moved: with the bottle, and at the lever. */
  goesOn(): void {
    const { bottle, of: { mind, kept, home } } = this
    if (this.dark && mind.does !== 'gropes' && mind.does !== 'down' && mind.does !== 'bears') {
      mind.begins('gropes')
    }
    if (mind.does === 'gropes' && mind.atS > DARKNESS.pulls) {
      this.dark = false
      this.darkS = 0
      Object.assign(mind.last, { x: home.breaker, y: home.floor - BREAKER.high })
      mind.begins('looks')
    }
    if (this.fetches && mind.does === 'looks' && mind.atS > PICKS.looks && bottle.rests && this.byIt) {
      Object.assign(mind.last, { x: bottle.x, y: bottle.y })
      mind.begins('picks')
    }
    if (mind.does === 'picks') {
      if (!bottle.held && !bottle.rests) {
        mind.begins('looks')
      } else if (mind.atS > PICKS.takes) {
        bottle.held = true
        kept.keeps = true
        this.fetches = false
      }
    } else if (bottle.held) {
      bottle.held = false
      bottle.gone = true
    }
  }

  /* Its hand comes down to where it lies. */
  private get byIt(): boolean {
    const { bottle, of: { home: { floor, track } } } = this
    return floor - bottle.y < PICKS.low && bottle.x > track[0] - PICKS.arm && bottle.x < track[1] + PICKS.arm
  }

  /* What of it his hand reaches, unless something else lies nearer. */
  near(at: Spot, other: Spot | null = null): Way | null {
    if (!this.of.walker.inside) {
      return null
    }
    const least = other === null ? Infinity : Math.hypot(other.x - at.x, other.y - at.y)
    return this.lever(at, BREAKER.takes) && Math.abs(this.of.home.breaker - at.x) < least ? 'breaker' : !this.rests && this.bottle.near(at, Math.min(BOTTLE.takes, least)) ? 'bottle' : null
  }

  /* His arm reaches just that. */
  there(what: Way): boolean {
    const { walker: { inside, middle } } = this.of
    return inside && (what === 'breaker' ? this.lever(middle, BREAKER.takes) : !this.rests && this.bottle.near(middle, BOTTLE.takes))
  }

  /* He stands by the lever, and it can be pulled. */
  lever({ x, y }: Spot, r: number): boolean {
    const { home, room, walker } = this.of
    return !this.rests && !this.dark && walker.inside && Math.abs(home.breaker - x) < r && inRoom(room, Math.floor(x), Math.floor(y)) && home.floor - y < HEAD_AT.y + BREAKER.takes
  }

  /* What of it the pointer is on. */
  under(at: Spot): { what: Way; at: Spot } | null {
    const { bottle, of: { home, walker } } = this
    const lever = { x: home.breaker, y: home.floor - BREAKER.high }
    if (!walker.inside || this.rests) {
      return null
    }
    return bottle.near(at, BREAKER.point) ? { what: 'bottle', at: { x: bottle.x, y: bottle.y } } : !this.dark && Math.hypot(lever.x - at.x, lever.y - at.y) < BREAKER.point ? { what: 'breaker', at: lever } : null
  }

  does(what: Way): void {
    if (what === 'bottle') {
      this.bottle[this.bottle.his ? 'drops' : 'take']()
    } else {
      this.dark = true
      this.darkS = 0
      this.of.noise.makes({ x: this.of.home.breaker, y: this.of.home.floor - BREAKER.high }, BREAKER.clicks)
    }
  }

  /* How much of the light is on, 0 to 1. */
  get power(): number {
    const { dark, darkS } = this
    return clamp(dark ? 1 - darkS / BREAKER.falls : darkS / BREAKER.falls)
  }

  /* So much of the last bolt is still to be seen, 1 at first. */
  bolt(calm: boolean): number {
    return Math.max(0, 1 - this.boltS / (calm ? SPARK.calmS : SPARK.boltS))
  }

  /* Sparks still run over it. */
  get crackles(): boolean {
    return this.boltS < Math.min(SPARK.sparksS, DOWN.shock)
  }
}
