import { clamp } from '../../base/math'
import { inHollow, type Box, type Spot } from '../plans/plan'
import { HOLLOWS, INNER, LOCK, MOUTH, WAYS } from '../plans/yardRooms.constants'
import type { Weight } from '../weight/weight.constants'
import { CLEAR, TURNS, WEIGHS } from './lock.constants'

/* A mouth that is shut is no way through, but it is still where one goes in. */
const SHUT = { ...MOUTH, x1: MOUTH.x0 }
/* What one can go through, by which of the two doors lets one: asked for at every cell, so it is always one of these. */
const THROUGH: readonly (readonly Box[])[] = [[SHUT, ...WAYS], [MOUTH, ...WAYS], [SHUT, INNER, ...WAYS], [MOUTH, INNER, ...WAYS]]

/* All one can be in behind it. */
const WITHIN = { rooms: HOLLOWS, doors: [INNER, ...WAYS] }

const between = (x: number, [a, b]: readonly [number, number]): boolean => x > a && x < b

/* The lock of the yard: two doors of which only one is ever open, and between them the air that comes and goes. */
export class Airlock {
  /* How far the outer door is open, how much air there is, how far the inner door is open. */
  outer = 0
  air = 0
  inner = 0
  /* Where it leads now. */
  goal: 'in' | 'out' = 'out'
  /* Seconds since the air began to come or to go. */
  sinceS = Infinity
  /* Where he is going, 0 out and 1 in, softly: it follows which way he walks, also while the doors still wait for what he does. */
  heads = 1
  private walks: { x: number; in: boolean } = { x: NaN, in: true }
  private lets = 0

  get doors(): readonly Box[] {
    return THROUGH[this.lets]
  }

  get weight(): Weight {
    return this.air > WEIGHS ? 'full' : 'none'
  }

  static holds = ({ x, y }: Spot): boolean => x >= LOCK.x0 && x < LOCK.x1 && y > LOCK.y0 && y < LOCK.y1

  /* `him`: his middle, or null while he is in his ship. Between which columns one can now go where one could not, or the other way about. */
  step(dt: number, him: Spot | null): Box | null {
    this.goal = this.leads(him)
    this.sinceS += dt
    this.turns(dt, him?.x ?? NaN)
    const [door, x] = [dt / TURNS.doorS, him?.x ?? NaN]
    if (this.goal === 'in') {
      this.outer = between(x, CLEAR.outer) ? this.outer : clamp(this.outer - door)
      this.breathe(this.outer === 0 ? dt : 0)
      this.inner = this.air === 1 ? clamp(this.inner + door) : this.inner
    } else {
      this.inner = between(x, CLEAR.inner) ? this.inner : clamp(this.inner - door)
      this.breathe(this.inner === 0 ? -dt : 0)
      const asked = him !== null && (Airlock.holds(him) || Airlock.nears(him))
      this.outer = this.air > 0 ? this.outer : clamp(this.outer + (asked ? door : between(x, CLEAR.outer) ? 0 : -door))
    }
    return this.changes()
  }

  private static nears = ({ x, y }: Spot): boolean => x > MOUTH.x0 - TURNS.nears && x < MOUTH.x1 && Math.abs(y - (MOUTH.y0 + MOUTH.y1) / 2) < TURNS.high

  private leads(him: Spot | null): 'in' | 'out' {
    if (him === null) {
      return 'out'
    }
    if (him.x >= LOCK.x1 && inHollow(WITHIN, Math.floor(him.x), Math.floor(him.y))) {
      return 'in'
    }
    return !Airlock.holds(him) ? 'out' : him.x > TURNS.in ? 'in' : him.x < TURNS.out ? 'out' : this.goal
  }

  /* A step or two one way is no turning round yet. */
  private turns(dt: number, x: number): void {
    const { walks } = this
    const gone = x - walks.x
    if (!(Math.abs(gone) < TURNS.round)) {
      Object.assign(walks, { x, in: Number.isNaN(gone) || gone > 0 })
    } else if (gone > 0 === walks.in) {
      walks.x = x
    }
    this.heads = clamp(this.heads + (walks.in ? dt : -dt) / TURNS.headsS)
  }

  private breathe(by: number): void {
    const was = this.air
    this.air = clamp(this.air + by / TURNS.airS)
    this.sinceS = this.air !== was && (was === 0 || was === 1) ? 0 : this.sinceS
  }

  private changes(): Box | null {
    const now = (this.outer > TURNS.lets ? 1 : 0) + (this.inner > TURNS.lets ? 2 : 0)
    const other = now ^ this.lets
    this.lets = now
    return other === 0 ? null : (other & 1) === 1 ? MOUTH : INNER
  }
}
