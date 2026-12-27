import { clamp } from '../../base/math'
import type { Input } from '../../flight/input'
import { KEYS } from '../../flight/keys.constants'
import type { Flaming } from '../loads/byHand'
import { Airlock } from '../lock/airlock'
import { Loosened } from '../lock/loosened'
import { inHollow, type Box, type Spot } from '../plans/plan'
import { HOLLOWS, INNER, MOUTH, WAYS } from '../plans/yardRooms.constants'
import type { Dyes } from '../look/yard/inks'
import { WALL } from '../view/view.constants'
import { Deeds } from './deeds/deeds'
import type { HomeKept } from './deeds/kept'
import { Dwellers } from './folk/dwellers'
import { Lamplight } from './folk/lamplight'
import { DIMS_S, FRAMES, SWEEP, type RoomName } from './rooms.constants'

/* All of the house there is to be in, whichever doors are shut. */
const ALL = { rooms: HOLLOWS, doors: [MOUTH, INNER, ...WAYS] }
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

  readonly folk: Dwellers
  readonly deeds: Deeds
  private readonly lamps = new Lamplight()

  constructor(private readonly calm: boolean, { dyes, salt, kept, saves }: Of) {
    this.folk = new Dwellers(dyes, salt, calm)
    this.deeds = new Deeds(kept, this.folk, saves, calm)
    for (const room of this.deeds.kept.out) {
      this.light[room as RoomName] = 0
    }
  }

  /* The wall is open on all of it: he is in there with them. */
  get lives(): boolean {
    return this.open === 1 && this.front === LAST && this.seen === 1
  }

  /* What leaks in there is within reach of his flame. */
  burns(him: Spot): boolean {
    return this.lives && this.deeds.leaks(him)
  }

  /* His flame, by its key or by the button on what leaks, as long as it is held. True while that has him. */
  works(dt: number, input: Input, him: Spot, hand?: Flaming): boolean {
    this.held = hand?.pressed === true || (this.held && hand?.down === true)
    return this.deeds.welds(dt, input.down(KEYS.tool[0]) === 1 || this.held, him)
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
  step(dt: number, him: Spot | null, left = false): Box | null {
    this.t += dt
    const other = this.lock.step(dt, him)
    const within = him !== null && inHollow(ALL, Math.floor(him.x), Math.floor(him.y))
    this.open = clamp(this.open + (within ? dt : -dt) * WALL.opens)
    if (this.open === 0) {
      this.front = INNER.x0
      this.seen = this.calm ? 0 : 1
      return other
    }
    this.opens(dt, this.lock.inner > 0)
    this.left.step(dt, this.lock.weight !== 'none', this.calm)
    this.light.lock = this.lock.air
    for (const room of ['living', 'bridge'] as const) {
      this.light[room] = clamp(this.light[room] + ((this.deeds.kept.out.includes(room) ? -1 : 1) * dt) / DIMS_S)
    }
    const among = this.lock.inner > 0 ? him : null
    const lit = this.lamps.step(dt, this.folk, this.deeds.kept.out)
    if (lit !== null) {
      this.deeds.lamp(lit)
    }
    this.folk.step(dt, among)
    this.deeds.step(dt, among, left)
    return other
  }
}
