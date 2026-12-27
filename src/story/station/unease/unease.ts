import { clamp, hash, smooth, TAU } from '../../base/math'
import type { Motes } from '../faults/look/motes'
import { inRoom, type Kind, type Room, type Spot } from '../plans/plan'
import type { Walker } from '../walk/walker'
import { LASTS, OUT, PIPE, PIPES, QUIET, SHED, THING, type Rows, type Stirs } from './unease.constants'

const ALL: readonly Stirs[] = ['thing', 'pipe', 'dust', 'lamp']

/* What stirs just now: where, how long already, and in which room. */
export interface Stirring { is: Stirs; at: Spot; t: number; room: Room; rows?: Rows; side?: -1 | 1 }

/* Where what runs along inside a pipe is just now: it comes from behind him and goes by over him. */
export const runsAt = ({ at, t, side = 1 }: Pick<Stirring, 'at' | 't' | 'side'>): number => at.x - side * PIPE.from * (1 - clamp(t / PIPE.comesS))

interface With {
  seed: number
  kind: Kind
  calm: boolean
  rooms: readonly Room[]
  motes: Motes
  /* The rooms that are still dead. */
  dead(): readonly Room[]
}

/* A dead station is not quite still: one thing at a time, long quiet between, and nothing of it touches him. It ends with the last room that is mended. */
export class Unease {
  now: Stirring | null = null
  /* How brightly the lamps that still burn do so, 0 to 1. */
  lamps = 1
  /* The one that goes by: how far it can be made out, whether it listens, and which way it goes. */
  seen = 0
  listens = false
  way = 1
  private quietS: number = QUIET.first
  private n = 0
  private last: readonly Stirs[] = []
  /* Since when his light has it: it stands there a moment before it is off. */
  private caughtS = 0

  constructor(private readonly at: With) {}

  private own(salt: number): number {
    return hash(this.at.seed + this.n * 97, salt)
  }

  step(dt: number, w: Walker): void {
    if (this.now !== null) {
      this.now.t += dt
      this.goes(this.now, dt, w)
      if (this.now.t >= LASTS[this.now.is]) {
        this.ends()
      }
      return
    }
    if (!w.inside || this.at.dead().length === 0) {
      return
    }
    this.quietS -= dt
    if (this.quietS <= 0) {
      this.begins(w)
    }
  }

  private ends(): void {
    this.now = null
    this.lamps = 1
    this.seen = 0
    this.quietS = QUIET.least + QUIET.more * this.own(61)
  }

  /* None comes again before two others were there, and what has no place here is passed over. */
  private begins(w: Walker): void {
    this.n++
    const from = Math.floor(this.own(62) * ALL.length)
    for (let k = 0; k < ALL.length; k++) {
      const is = ALL[(from + k) % ALL.length]
      const now = this.last.includes(is) ? null : this.placed(is, w)
      if (now !== null) {
        this.last = [is, ...this.last.slice(0, 1)]
        this.now = { is, t: 0, ...now }
        return
      }
    }
    /* Nothing had its place here: a longer quiet, and the older of the two may come again. */
    this.last = this.last.slice(0, 1)
    this.quietS = QUIET.least
  }

  private placed(is: Stirs, w: Walker): Pick<Stirring, 'at' | 'room' | 'rows' | 'side'> | null {
    const { rooms, dead, kind } = this.at
    const { x, y } = w.middle
    const own = rooms.find((r) => inRoom(r, x, y))
    if (is === 'thing') {
      return this.lurks(w)
    }
    if (is === 'lamp') {
      const room = own ?? rooms[0]
      return { room, at: { x, y } }
    }
    if (own === undefined || !dead().includes(own)) {
      return null
    }
    const ahead = clamp(x + (w.left ? -1 : 1) * (is === 'pipe' ? PIPE.ahead : SHED.ahead), own.x0 + 12, own.x1 - 12)
    if (is === 'dust') {
      return { room: own, at: { x: ahead, y: this.roofOf(own, ahead, w) } }
    }
    const pipe = PIPES[kind]?.find((p) => rooms[p.room] === own)
    return pipe === undefined ? null : { room: own, rows: pipe, side: ahead < x ? -1 : 1, at: { x: ahead, y: (pipe.y0 + pipe.y1) / 2 } }
  }

  /* The ceiling over a place in a room. */
  private roofOf(room: Room, x: number, { on }: Walker): number {
    let y = Math.floor((room.y0 + room.y1) / 2)
    while (y > room.y0 && !on.hard(x, y - 1)) {
      y--
    }
    return y
  }

  /* Behind him or far off, along the ceiling of a room that is dead. */
  private lurks(w: Walker): Pick<Stirring, 'at' | 'room'> | null {
    const { x } = w.middle
    const back = w.left ? 1 : -1
    const places = this.at.dead().flatMap((room) => [room.x0 + THING.within, room.x1 - THING.within].map((k) => ({ room, x: k })))
    const fits = places.filter((k) => Math.abs(k.x - x) > THING.far && (Math.sign(k.x - x) === back || Math.abs(k.x - x) > THING.sees))
    if (fits.length === 0) {
      return null
    }
    const behind = fits.filter((k) => Math.sign(k.x - x) === back)
    const dark = behind.length > 0 ? behind : fits
    const { room, x: from } = dark[Math.floor(this.own(63) * dark.length)]
    this.way = from < (room.x0 + room.x1) / 2 ? 1 : -1
    this.caughtS = 0
    return { room, at: { x: from, y: this.roofOf(room, from, w) } }
  }

  private goes(now: Stirring, dt: number, w: Walker): void {
    const { motes, calm } = this.at
    const ticks = (many: number): boolean => Math.floor(now.t * many) !== Math.floor((now.t - dt) * many)
    if (now.is === 'lamp') {
      this.lamps = 1 - smooth(0, OUT.goesS, now.t) * (1 - smooth(LASTS.lamp - OUT.comesS, LASTS.lamp, now.t))
    } else if (now.is === 'thing') {
      this.creeps(now, dt, w)
    } else if (now.is === 'dust') {
      if (ticks(SHED.many / LASTS.dust)) {
        motes.dust({ x0: now.at.x - SHED.half * (0.3 + now.t / LASTS.dust), x1: now.at.x + SHED.half * (0.3 + now.t / LASTS.dust), y0: now.at.y, y1: now.at.y + 2 }, 1)
      }
    } else if (now.t < PIPE.comesS && ticks(calm ? PIPE.sheds / 2 : PIPE.sheds)) {
      /* From a pipe up there it falls; over one at the floor it hangs, shaken up. */
      const x = runsAt(now)
      const y = now.at.y > 0 ? now.at.y - PIPE.dust : now.at.y + 3
      motes.dust({ x0: x - PIPE.half, x1: x + PIPE.half, y0: y, y1: y + 2 }, 1)
    }
  }

  /* On along the ceiling, with halts to listen; his light it does not bear. */
  private creeps(now: Stirring, dt: number, w: Walker): void {
    const { at, room } = now
    const [dx, dy] = [at.x - w.middle.x, at.y - w.middle.y]
    const lit = w.inside && Math.hypot(dx, dy) < THING.sees && dx < 0 === w.left && Math.abs(dy) < Math.abs(dx) * THING.wide
    const was = this.caughtS
    if (was > 0 || lit || Math.hypot(dx, dy) < THING.far * 0.7) {
      this.caughtS += dt
    }
    const bolts = this.caughtS > THING.stares
    if (bolts && was <= THING.stares) {
      this.way = dx < 0 ? -1 : 1
      now.t = LASTS.thing - THING.fades
    } else if (!bolts && this.caughtS > 0) {
      /* Caught: it looks back at him, and its time stands still. */
      this.way = dx < 0 ? 1 : -1
      now.t = now.t < 1.6 ? now.t + dt * 3 : now.t - dt
    }
    this.listens = !bolts && (this.caughtS > 0 || Math.sin(now.t * THING.steps * TAU) < -0.2)
    const pace = bolts ? THING.bolts : this.listens ? 0 : THING.pace
    const x = clamp(at.x + this.way * pace * dt, room.x0 + 6, room.x1 - 6)
    now.at = { x, y: this.roofOf(room, x, w) }
    this.seen = smooth(0, 1.6, now.t) * (1 - smooth(LASTS.thing - THING.fades, LASTS.thing, now.t))
  }
}
