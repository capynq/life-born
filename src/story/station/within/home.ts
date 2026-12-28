import { clamp } from '../../base/math'
import type { Input } from '../../flight/input'
import { KEYS } from '../../flight/keys.constants'
import type { Flaming } from '../loads/byHand'
import { Airlock } from '../lock/airlock'
import { Loosened } from '../lock/loosened'
import { Throw } from '../ball/throw'
import { Breach } from '../breach/breach'
import type { Blown } from '../breach/wind'
import { Flung } from '../breach/flung'
import { inHollow, type Box, type Spot } from '../plans/plan'
import { HOLLOWS, INNER, MOUTH, WAYS } from '../plans/yardRooms.constants'
import type { Dyes } from '../look/yard/inks'
import { HOLE } from '../breach/breach.constants'
import { WALL } from '../view/view.constants'
import { Deeds } from './deeds/deeds'
import type { HomeKept } from './deeds/kept'
import { Dwellers } from './folk/dwellers'
import { Lamplight } from './folk/lamplight'
import { DIMS_S, FRAMES, SWEEP, type RoomName } from './rooms.constants'

/* All of the house there is to be in, whichever doors are shut. */
const ALL = { rooms: HOLLOWS, doors: [MOUTH, INNER, ...WAYS] }
/* The same doors without the one to the well, for each way the lock can stand. */
const BARRED = new Map<readonly Box[], readonly Box[]>()
const LAST = FRAMES.bridge.left + FRAMES.bridge.w + SWEEP.soft

/* Whose rooms they are, what is kept of them, and who is told as soon as there is something to keep. */
interface Of { dyes: Dyes; salt: number; kept?: HomeKept; saves(k: HomeKept): void }

/* The rooms of the house: the lock that lets him in, how far the wall is open, what burns in there, who lives there, and what he can do among them. */
export class Home {
  readonly lock = new Airlock()
  readonly left = new Loosened()
  /* How far the wall before the lock is open, and up to which column it is behind that. */
  open = 0
  front: number = INNER.x0
  /* How much of what is behind it is seen: for calm eyes no edge runs through the rooms, they come and go in their place. */
  seen = 1
  /* How much of the light of its lamps each room has. */
  readonly light: Record<RoomName, number> = { lock: 0, living: 1, well: 1, bridge: 1 }
  t = 0
  private held = false
  /* What is down has done its one deed: it is no flame until it is let go. */
  private spent = false

  readonly folk: Dwellers
  readonly deeds: Deeds
  readonly breach: Breach
  readonly flung: Flung
  readonly throws: Throw
  private readonly lamps = new Lamplight()

  constructor(readonly calm: boolean, { dyes, salt, kept, saves }: Of) {
    this.folk = new Dwellers(dyes, salt, calm)
    this.deeds = new Deeds(kept, this.folk, saves, calm)
    this.breach = new Breach(this.deeds.kept, this.folk, { civ: salt, calm, saves: () => saves(this.deeds.kept) })
    this.deeds.breach = this.breach
    this.flung = new Flung(calm)
    this.throws = new Throw(this.deeds.ball)
    this.deeds.ball.barred = this.breach.bars
    if (this.breach.open) {
      this.light.living = 0
    }
    for (const room of this.deeds.kept.out) {
      this.light[room as RoomName] = 0
    }
  }

  /* The wall is open on all of it: he is in there with them. */
  get lives(): boolean {
    return this.open === 1 && this.front === LAST && this.seen === 1
  }

  /* The ways that are open now. */
  get doors(): readonly Box[] {
    const { doors } = this.lock
    if (!this.breach.bars) {
      return doors
    }
    let less = BARRED.get(doors)
    if (less === undefined) {
      less = doors.filter((k) => k !== WAYS[0])
      BARRED.set(doors, less)
    }
    return less
  }

  get weight(): Airlock['weight'] {
    return this.lock.weight
  }

  /* What leaks in there is within reach of his flame. */
  burns(him: Spot): boolean {
    return this.lives && (this.breach.near(him) || this.deeds.leaks(him))
  }

  /* He has the ball: his keys and the button throw it. */
  get holds(): boolean {
    return this.deeds.ball.his
  }

  /* His hands are full of it, for all but the hole in the wall. */
  full(him: Spot): boolean {
    return this.holds && !this.breach.near(him)
  }

  /* His flame, by its key or by the button on what leaks, as long as it is held. True while that has him. By an open hole the ball only goes: to let his flame on it, or out through it. */
  works(dt: number, input: Input, him: Spot, { at, left, hand }: { at: Spot; left: boolean; hand?: Flaming }): boolean {
    const { breach, deeds: { ball } } = this
    const [by, key] = [breach.near(him), input.down(KEYS.tool[0]) === 1]
    const any = by && ball.his && hand?.any === true
    this.spent &&= key || hand?.down === true
    if (this.throws.step(input, at, him, { left, hand, may: !by })) {
      this.spent = true
    } else if (by && ball.his && !breach.ready && (any || input.took(KEYS.tool[0]))) {
      ball.drops()
      this.spent = true
    }
    this.held = hand?.pressed === true || any || (this.held && hand?.down === true)
    const on = !this.spent && (key || this.held)
    if (breach.welds(dt, on, him)) {
      ball.drops()
      return true
    }
    return !ball.his && this.deeds.welds(dt, on, him)
  }

  private opens(dt: number, on: boolean): void {
    if (this.calm) {
      this.seen = clamp(this.seen + (on ? dt : -dt) * WALL.opens)
      this.front = this.seen > 0 ? LAST : INNER.x0
      return
    }
    this.front = on ? Math.min(LAST, this.front + SWEEP.opens * dt) : Math.max(INNER.x0, this.front - SWEEP.shuts * dt)
  }

  /* `him`: his middle, or null while he is in his ship; `left`: he faces that way. Between which columns there is another way now, if there is. */
  step(dt: number, him: Spot | null, left = false, free = true): Box | null {
    this.t += dt
    const other = this.lock.step(dt, him)
    const within = him !== null && inHollow(ALL, Math.floor(him.x), Math.floor(him.y))
    this.open = clamp(this.open + (within ? dt : -dt) * WALL.opens)
    if (this.open === 0) {
      this.front = INNER.x0
      this.seen = this.calm ? 0 : 1
      this.breach.away()
      this.rests()
      return other
    }
    this.opens(dt, this.lock.inner > 0)
    this.left.step(dt, this.lock.weight !== 'none', this.calm)
    this.light.lock = this.lock.air
    const among = this.lock.inner > 0 ? him : null
    const way = this.night(dt, among, free)
    for (const room of ['living', 'bridge'] as const) {
      this.light[room] = clamp(this.light[room] + ((this.deeds.kept.out.includes(room) ? -1 : 1) * dt) / DIMS_S)
    }
    if (!this.breach.bright) {
      this.light.living = this.breach.lit(HOLE.x)
    }
    const lit = this.lamps.step(dt, this.folk, this.deeds.kept.out)
    if (lit !== null) {
      this.deeds.lamp(lit)
    }
    this.folk.step(dt, among)
    this.deeds.step(dt, among, left)
    this.deeds.ball.step(dt, among, this.pulls)
    return other === null || way === null ? other ?? way : { x0: Math.min(other.x0, way.x0), y0: Math.min(other.y0, way.y0), x1: Math.max(other.x1, way.x1), y1: Math.max(other.y1, way.y1) }
  }

  private readonly pulls = (k: Blown, dt: number, heavy?: number): boolean => this.breach.wind.pulls(k, dt, heavy)

  /* The rock, and all it does. The way that has changed with it, if one has. */
  private night(dt: number, among: Spot | null, free: boolean): Box | null {
    const { breach, flung, deeds: { ball } } = this
    const was = breach.phase
    const turned = breach.step(dt, this.lives ? among : null, free)
    if (breach.phase === 'blows' && was === 'none') {
      flung.begin()
      ball.drops()
      ball.knocks.sweeps()
    }
    flung.step(dt, this.pulls, breach.plate === 1 || !breach.open, breach.phase === 'blows')
    ball.barred = breach.bars
    ball.holed = breach.gapes
    return turned ? WAYS[0] : null
  }

  /* Nobody sees it: they have tidied up. */
  private rests(): void {
    const { flung, deeds: { ball } } = this
    if (this.breach.phase !== 'blows') {
      flung.over()
    }
    ball.drops()
    if (ball.lost > 0) {
      ball.anew()
    }
    ball.knocks.tidy()
  }
}
