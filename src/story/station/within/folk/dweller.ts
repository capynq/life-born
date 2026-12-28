import { clamp, hash } from '../../../base/math'
import type { Clothes } from '../../../village/folk/near/clothes'
import type { Spot } from '../../plans/plan'
import { CROSS, FLOORS, LAMPS, MEETS, PACE, PASSES, POSTS } from './folk.constants'
import type { Seen } from './figure'
import { eases, goes, holds, newPose, type Pose } from './pose'

const afloat = (x: number): boolean => x > CROSS.from && x < CROSS.to

/* One who lives in the rooms: he goes from one thing to do to the next, on his feet or afloat, and has eyes for who comes by. */
export class Dweller {
  x = 0
  y = 0
  left = false
  phase = 0
  /* Which of the places he is at, or on his way to, and the seconds since he came there. */
  at: number
  t = 0
  there = true
  /* How far aside he has stepped for him. */
  aside = 0
  turned = 1
  /* How far he has gone back to the wall to let another by. */
  back = 0
  /* The seconds he still waves, eats what he was given, jumps for joy, and shows what he would like. */
  waves = 0
  eats = 0
  hops = 0
  shows = 0
  /* And looks up at a lamp that went out. */
  ups = 0
  /* The seconds his thanks are seen over his head. */
  hearts = 0
  /* How much faster than on other days he walks, and how far he leans over, about his middle or what his hands hold on to. */
  haste = 1
  tilt = 0
  /* What he does in place of all this, for as long as it has him. */
  led: ((q: Dweller, dt: number) => void) | null = null
  readonly pose: Pose = newPose()
  readonly want: Pose = newPose()
  private stays: number
  private quiet = 0
  private n = 0

  constructor(readonly id: number, readonly clothes: Clothes, readonly long: boolean, post: number, private readonly salt: number) {
    this.at = post
    this.put(post)
    this.t = hash(id, salt) * 6
    this.stays = this.longs()
    holds(this.want, POSTS[post].act, this.t, id)
    Object.assign(this.pose, this.want)
  }

  private longs(): number {
    const { least, most } = POSTS[this.at]
    return least + (most - least) * hash(this.id * 31 + this.n, this.salt)
  }

  get act(): string {
    return this.there ? POSTS[this.at].act : 'goes'
  }

  /* He is through with it and may go on to another. */
  get done(): boolean {
    return this.there && this.t > this.stays && this.eats <= 0 && this.shows <= 0
  }

  /* How far the bubble with what he would like is open. */
  get asks(): number {
    return clamp(Math.min(this.shows, MEETS.showS - this.shows) * 5)
  }

  /* Whether this one can be spoken to and given a thing. */
  get awake(): boolean {
    return this.act !== 'sleep'
  }

  /* He is there already. */
  put(post: number): void {
    const { x, y, left } = POSTS[post]
    Object.assign(this, { at: post, x, y, left, turned: left ? -1 : 1, there: true, t: 0, haste: 1, tilt: 0, led: null })
  }

  /* Whatever he was at or asleep over, he is on his feet. */
  wakes(): void {
    this.eats = this.shows = 0
    this.y = POSTS[this.at].act === 'sleep' ? FLOORS : this.y
  }

  sends(post: number): void {
    this.at = post
    this.there = false
    this.n++
  }

  /* `him`: the pilot's middle, or null; `other`: who of them comes so near that one of the two gives way. */
  step(dt: number, him: Spot | null, other: Dweller | null = null): void {
    this.t += dt
    this.eats = Math.max(0, this.eats - dt)
    this.shows = Math.max(0, this.shows - dt)
    this.waves = Math.max(0, this.waves - dt)
    this.hops = Math.max(0, this.hops - dt)
    this.quiet = Math.max(0, this.quiet - dt)
    this.ups = Math.max(0, this.ups - dt)
    this.hearts = Math.max(0, this.hearts - dt)
    if (this.led !== null) {
      this.aside *= Math.exp(-dt * 6)
      this.back *= Math.exp(-dt * 6)
      this.led(this, dt)
      eases(this.pose, this.want, dt)
      this.turned += ((this.left ? -1 : 1) - this.turned) * (1 - Math.exp(-dt * PACE.turns))
      return
    }
    const near = him !== null && this.awake && Math.abs(him.y - this.y + 9) < 40 ? him.x - this.x : null
    if (this.there) {
      this.back -= this.back * (1 - Math.exp(-dt * 5))
      holds(this.want, POSTS[this.at].act, this.t, this.id)
    } else {
      this.goes(dt, near, other)
    }
    this.minds(near)
    this.glances(near, other)
    if (this.eats > 0) {
      this.munches()
    }
    eases(this.pose, this.want, dt)
    this.turned += ((this.left ? -1 : 1) - this.turned) * (1 - Math.exp(-dt * PACE.turns))
    /* He makes room, and comes back to his place. */
    const sits = this.want.sits > 0 || this.want.lies > 0
    const away = near !== null && !sits && Math.abs(near) < MEETS.room ? -Math.sign(near || 1) * (MEETS.room - Math.abs(near) + 2) : this.there && !sits && other !== null ? this.leans(other) : 0
    this.aside += (away - this.aside) * (1 - Math.exp(-dt * 4))
  }

  /* Out of the way of one who walks by, as he comes nearer. */
  private leans(other: Dweller): number {
    const gap = other.x - this.x
    return -Math.sign(gap || 1) * PASSES.leans * clamp((PASSES.near - Math.abs(gap)) / 8)
  }

  /* He who walks goes behind one who stands, and of two who walk the later one behind the first. */
  private yields(near: number | null, other: Dweller | null): boolean {
    return (near !== null && Math.abs(near) < PASSES.near) || (other !== null && (other.there || other.id < this.id))
  }

  /* His eyes go to who passes him, and up to a lamp that went out. */
  private glances(near: number | null, other: Dweller | null): void {
    const { want } = this
    if (near === null && other !== null && want.away < 0.5) {
      want.head += (Math.sign(other.x - this.x) === (this.left ? -1 : 1) ? 0 : this.left ? -0.8 : 0.8) * clamp((PASSES.near - Math.abs(other.x - this.x)) / 10)
    }
    const up = clamp(Math.min(this.ups, LAMPS.upS - this.ups) * 4)
    want.nod += (-0.62 - want.nod) * up
    want.head *= 1 - up * 0.7
  }

  private goes(dt: number, near: number | null, other: Dweller | null): void {
    const { x: tx, y: ty, left } = POSTS[this.at]
    const floats = afloat(this.x) || (POSTS[this.at].act === 'play' && Math.abs(this.x - tx) < 34)
    const gap = tx - this.x
    /* Before one who stands in the way he waits a moment, and then goes past. */
    const waits = near !== null && !floats && Math.sign(near) === Math.sign(gap) && Math.abs(near) < 15 && this.t % 6 < 2.5
    const back = !floats && this.yields(near, other)
    this.back += ((back ? 1 : 0) - this.back) * (1 - Math.exp(-dt * 5))
    const slows = back && other !== null && !other.there ? PASSES.slows : 1
    const step = waits ? 0 : Math.min(Math.abs(gap), dt * slows * this.haste * (floats ? PACE.floats : PACE.walks))
    this.x += Math.sign(gap) * step
    this.left = gap === 0 ? this.left : gap < 0
    if (floats) {
      const q = clamp((this.x - CROSS.from) / (CROSS.to - CROSS.from))
      const over = POSTS[this.at].act === 'play' ? ty : FLOORS - CROSS.high * Math.sin(q * Math.PI)
      this.y += (over - this.y) * (1 - Math.exp(-dt * (POSTS[this.at].act === 'play' ? 1.6 : 5)))
    } else {
      this.y += (FLOORS - this.y) * (1 - Math.exp(-dt * 7))
      this.phase += step / PACE.stride
    }
    goes(this.want, this.t, this.id, floats)
    this.want.going *= waits ? 0 : 1
    if (Math.abs(tx - this.x) < 0.5 && (ty === FLOORS || POSTS[this.at].act !== 'play' || Math.abs(ty - this.y) < 2)) {
      this.x = tx
      this.y = ty
      this.left = left
      this.there = true
      this.t = 0
      this.stays = this.longs()
    }
  }

  /* His head goes after who comes by, and once in a while he lifts a hand. */
  private minds(near: number | null): void {
    if (near === null || Math.abs(near) > MEETS.looks) {
      return
    }
    const behind = Math.sign(near) !== (this.left ? -1 : 1)
    const much = clamp((MEETS.looks - Math.abs(near)) / 10)
    const toUs = this.left ? -1 : 1
    this.want.head = this.want.head * (1 - much) + much * (this.want.away > 0.5 ? Math.sign(near) * 0.9 : behind ? 1.7 * toUs : 0.5 * toUs)
    this.want.nod *= 1 - much
    if (this.want.sits === 0 && this.there && behind && Math.abs(near) < MEETS.greets && POSTS[this.at].act === 'stand') {
      this.left = near < 0
    }
    if (Math.abs(near) < MEETS.greets && this.quiet === 0) {
      this.waves = MEETS.waveS
      this.quiet = MEETS.againS
    }
  }

  private munches(): void {
    const { want } = this
    const bite = 0.5 + 0.5 * Math.sin(this.eats * 7)
    want.al = 0.4
    want.au = 8.6 + bite * 1.6
    want.af = 2.6 - bite * 0.6
    want.nod = -0.1 + 0.15 * bite
  }

  /* He is given something: a leap for joy first, and then it is eaten. */
  gets(): void {
    this.eats = MEETS.eatS
    this.hops = MEETS.hopS * 2
    this.shows = 0
  }

  get lift(): number {
    return this.hops > 0 && this.want.lies === 0 ? Math.abs(Math.sin((this.hops / MEETS.hopS) * Math.PI)) * (this.want.sits > 0 ? 1.5 : 4) : 0
  }

  /* As the figure is to be drawn. */
  seen(out: Seen): Seen {
    const { act } = this
    out.pose = this.pose
    out.clothes = this.clothes
    out.long = this.long
    out.phase = this.phase
    out.left = this.left
    out.turned = this.turned
    out.blinks = (this.t + this.id) % 3.7 < 0.13
    out.breath = Math.sin(this.t * 1.5 + this.id)
    out.waves = clamp(Math.min(this.waves, MEETS.waveS - this.waves) * 5)
    out.beat = this.t
    out.holds = this.eats > 0.4 ? 'fruit' : act === 'mend' ? 'wrench' : act === 'stir' ? 'spoon' : 'none'
    return out
  }
}
