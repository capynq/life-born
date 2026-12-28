import { clamp } from '../../base/math'
import type { Spot } from '../plans/plan'
import type { Dweller } from '../within/folk/dweller'
import { roomAt, type Dwellers } from '../within/folk/dwellers'
import { PACE } from '../within/folk/folk.constants'
import { goes, type Pose } from '../within/folk/pose'
import { DOOR, HOLE, PLIGHT } from './breach.constants'

/* What is so now: where he is, whether it blows or is closed, how far the door is shut, and the seconds since each. */
export interface Now { him: Spot | null; blows: boolean; shut: boolean; door: number; t: number; shutS: number }

/* `runs`: she comes last to the door; `hangs`: on the rail beside it; `goes`: he has given her a hand, or the others have; `out`: she is through the door, and one of them again; `lands`: the wind is over; `thanks`: she comes to him. */
type Does = 'runs' | 'hangs' | 'goes' | 'out' | 'lands' | 'thanks'

const FLOOR = 44
const BEYOND = DOOR.x1 + 8

/* Her arms over her head, both hands on the rail; her legs beat a little. */
function clings(p: Pose, t: number): void {
  p.going = p.bend = p.sits = p.lies = p.floats = p.rise = p.nod = 0
  p.away = -0.3
  p.head = 0.5
  Object.assign(p, { al: 1.6, au: 13.4, af: 0.8, bl: -1.4, bu: 13, bf: 0.6 + 0.3 * Math.sin(t * 7) })
}

/* Those who live there while the air goes: they run, and the last of them does not get through the door. */
export class Plight {
  /* Who that is. */
  one: Dweller | null = null
  does: Does = 'runs'
  private t = 0
  private told = false

  constructor(private readonly folk: Dwellers, private readonly calm: boolean) {}

  begin(): void {
    const { folk } = this
    this.one = null
    let far = -Infinity
    for (const q of folk.all) {
      if (roomAt(q.x) !== 'living') {
        if (folk.toLiving(q)) {
          folk.frees(q)
        }
        continue
      }
      q.wakes()
      folk.frees(q)
      q.haste = PLIGHT.haste
      const off = DOOR.x0 - q.x
      if (off > far) {
        far = off
        this.one = q
      }
    }
    if (this.one !== null) {
      this.does = 'runs'
      this.one.led = this.leads
    }
  }

  /* The door still waits for those who run, and for her who is led to it. */
  waits(t: number): boolean {
    const { one, does, folk } = this
    if (one !== null && does === 'goes') {
      return one.x < BEYOND
    }
    return t < DOOR.waitS && folk.all.some((q) => q !== one && q.x > 4 && q.x < BEYOND - 4)
  }

  /* The door is shut: whoever is still on the wrong side of it was through a moment before. */
  shuts(): void {
    for (const q of this.folk.all) {
      if (q !== this.one && q.x > 4 && q.x < DOOR.x0) {
        q.x = BEYOND
      }
    }
  }

  /* She hangs there, and he is near enough to give her a hand. */
  helps(m: Spot): boolean {
    return this.hangs && Math.abs(m.x - PLIGHT.rail.x) < PLIGHT.reach
  }

  get hangs(): boolean {
    return this.one !== null && this.does === 'hangs'
  }

  /* He has her by the hand; or the others open for her, once she can hold on no longer. */
  helped(): void {
    if (this.hangs) {
      this.does = 'goes'
      this.t = 0
    }
  }

  /* The air is out: nobody stays in there. */
  late(): void {
    if (this.one !== null && (this.does === 'runs' || this.does === 'hangs')) {
      this.does = 'goes'
      this.t = 0
    }
  }

  /* He has closed it. Whoever is still in there comes down; else the one he helped comes back to him. */
  saved(): void {
    const { one, does } = this
    if (one !== null) {
      if (does === 'out') {
        one.wakes()
        one.led = this.leads
      }
      this.told = false
      this.does = does === 'out' || (does === 'goes' && one.x > DOOR.x0) ? 'thanks' : 'lands'
      this.t = 0
    }
  }

  /* All as on any other day. */
  over(): void {
    const { one, folk } = this
    if (one !== null && this.does !== 'out') {
      this.frees(one)
    }
    this.one = null
    for (const q of folk.all) {
      q.haste = 1
    }
  }

  private frees(q: Dweller): void {
    this.one = null
    this.lets(q)
  }

  private lets(q: Dweller): void {
    q.led = null
    q.tilt = 0
    q.haste = 1
    this.folk.frees(q)
  }

  private now: Now = { him: null, blows: false, shut: false, door: 0, t: 0, shutS: 0 }

  step(dt: number, now: Now): void {
    this.now = now
    this.t += dt
    if (now.blows) {
      return
    }
    for (const q of this.folk.all) {
      if (q !== this.one && q.haste > 1 && roomAt(q.x) !== 'living') {
        q.haste = 1
      }
    }
  }

  /* What she does in place of all else, and how she looks at it. */
  private readonly leads = (q: Dweller, dt: number): void => {
    const { rail, hands } = PLIGHT
    switch (this.does) {
      case 'runs':
        if (this.walks(q, dt, rail.x - 4, PLIGHT.haste * 0.9) || this.now.t > DOOR.waitS + 2) {
          this.does = 'hangs'
          this.t = 0
        }
        break
      case 'hangs':
        clings(q.want, this.t)
        this.blows(q, dt)
        if (this.t > PLIGHT.holdsS) {
          this.late()
        }
        break
      case 'goes': {
        this.downs(q, dt)
        if (this.t > PLIGHT.slips && this.now.door < 0.3) {
          this.walks(q, dt, BEYOND + 14, 1.9)
        }
        if (q.x > BEYOND) {
          this.does = 'out'
          this.lets(q)
        }
        break
      }
      case 'lands':
        this.downs(q, dt)
        if (this.t > PLIGHT.lands * 2.4) {
          this.does = 'thanks'
          this.t = 0
        }
        break
      case 'out': break
      case 'thanks': this.thanks(q, dt); break
    }
    if (this.does !== 'hangs') {
      return
    }
    /* Her hands stay where they are, whatever the rest of her does. */
    q.x += (rail.x - q.x) * (1 - Math.exp(-dt * 9))
    q.y += (rail.y + hands - q.y) * (1 - Math.exp(-dt * 9))
  }

  /* The wind has her legs. */
  private blows(q: Dweller, dt: number): void {
    const beat = this.calm ? 0 : 0.09 * Math.sin(this.t * 8.3) + 0.05 * Math.sin(this.t * 13.7)
    q.tilt += (PLIGHT.much + beat - q.tilt) * (1 - Math.exp(-dt * 6))
    q.left = true
  }

  private downs(q: Dweller, dt: number): void {
    const k = 1 - Math.exp(-dt * 7)
    q.tilt -= q.tilt * k
    q.y += (FLOOR - q.y) * (1 - Math.exp(-dt * 5))
    goes(q.want, this.t, q.id, false)
    q.want.going = 0
  }

  /* True once she is there. */
  private walks(q: Dweller, dt: number, to: number, haste: number): boolean {
    const gap = to - q.x
    const step = Math.min(Math.abs(gap), dt * haste * PACE.walks)
    goes(q.want, this.t, q.id, false)
    q.want.bend = clamp((haste - 1) * 0.16)
    q.want.going = step > 0 ? 1 : 0
    q.x += Math.sign(gap) * step
    q.phase += step / PACE.stride
    q.left = gap === 0 ? q.left : gap < 0
    q.y += (FLOOR - q.y) * (1 - Math.exp(-dt * 7))
    return Math.abs(gap) < 1
  }

  /* To him, up to a step or two; there she lifts both hands, and hops. */
  private thanks(q: Dweller, dt: number): void {
    const { him, door } = this.now
    this.downs(q, dt)
    const by = him === null ? 0 : him.x + (q.x < him.x ? -PLIGHT.by : PLIGHT.by)
    if (this.told) {
      Object.assign(q.want, { al: 1.8, au: 12, af: 3, bl: -1.4, bu: 12, bf: 3, nod: -0.2 })
      if (q.hearts === 0) {
        this.frees(q)
      }
    } else if (him === null || roomAt(him.x) !== 'living' || this.t > PLIGHT.seeksS) {
      this.frees(q)
    } else if (q.x > DOOR.x0 - 3 && door > 0.2) {
      q.left = true
    } else if (this.walks(q, dt, by, 1.7)) {
      this.told = true
      q.left = him.x < q.x
      q.hearts = PLIGHT.thanksS
      q.hops = 1.1
      this.folk.cheer(HOLE, 90)
    }
  }
}
