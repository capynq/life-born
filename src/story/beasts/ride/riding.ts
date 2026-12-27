import { mix, smooth, turnTo } from '../../base/math'
import type { Input } from '../../flight/input'
import { KEYS } from '../../flight/keys.constants'
import { seenAt } from '../../hands/bench'
import type { Deed } from '../../hands/press/reach'
import type { Works } from '../../hands/works'
import type { Afoot } from '../../land/afoot'
import { FORE, WET } from '../../land/ground/ground.constants'
import type { Cell } from '../../land/here'
import type { Will } from '../../land/will'
import { isFree } from '../../river/answer/lean'
import { apart, offBy } from '../../village/lay/lie'
import type { Beasts } from '../beasts'
import { BeastBody } from '../body/beastBody'
import { backOf } from '../body/kind'
import type { Beast, Led } from '../herd/beast'
import { isOff, stands, steps, wayRound, type Land } from '../herd/footing'
import type { Herd } from '../herd/herd'
import { FRIGHT, HABITS, MOVES } from '../herd/herd.constants'
import { MOUNT, OFF, RIDES, SEAT } from './ride.constants'

/* He on its back: the keys that walk him steer it, the one that lets him leap makes it leap, and his hands bring him down again. */
export class Riding {
  who: Beast | null = null
  private herd: Herd | null = null
  private led: Led | null = null
  private wish = { x: 0, y: 0 }
  private springs = false
  /* The way it flies: over whatever is there if it comes down on firm ground. */
  private flight: { vx: number; vy: number; over: boolean } | null = null
  private s = 0
  private from = { col: 0, row: 0, climb: 0 }
  private readonly body = new BeastBody()

  constructor(private readonly beasts: Beasts, private readonly works: Works, private readonly afoot: Afoot) {
    works.hands.mounts = () => this.near()
  }

  /* The nearest that would have him. */
  private near(): (Deed & { at: Cell }) | null {
    const { beasts: { herds, land }, afoot, works } = this
    if (this.who !== null || herds.length === 0 || !isFree(afoot, works)) {
      return null
    }
    let least: number = MOUNT.reach
    let out: (Deed & { at: Cell }) | null = null
    for (const herd of herds) {
      for (const who of herd.beasts) {
        const far = apart(who, afoot.pilot)
        const back = backOf(who.kind)
        const free = who.led === null || who.led.is === 'comes' || who.led.is === 'rest'
        if (who.tame && !who.young && free && back >= MOUNT.least && far < least && !isOff(land, who)) {
          least = far
          out = { at: who, x: who.col, y: seenAt(works.bench.here, who) - back, run: () => this.mounts(herd, who) }
        }
      }
    }
    return out
  }

  private mounts(herd: Herd, who: Beast): void {
    const { works, afoot: { pilot } } = this
    works.line.clear()
    works.hands.drop()
    this.led = { is: 'saddle', step: (dt, land) => this.carries(dt, who, land) }
    this.herd = herd
    this.who = who
    this.s = 0
    this.flight = null
    this.from = { col: pilot.col, row: pilot.row, climb: pilot.climb }
    herd.leader = who
    herd.calms(1)
    who.led = this.led
    who.heeds = null
    who.begin('walk', 0)
    pilot.goal = null
    pilot.stop()
    pilot.sits = true
  }

  /* One step of what he wants; true while he is up there. */
  step(will: Will, input: Input): boolean {
    const { who } = this
    if (who === null) {
      return false
    }
    this.wish = { x: will.x, y: will.y }
    this.springs ||= will.act
    if (who.led !== this.led || who.dead || (this.s > MOUNT.s && !who.aloft && input.took(KEYS.hand[0]))) {
      this.ends()
    }
    return true
  }

  /* It goes where he looks to, round what is in its way. */
  private carries(dt: number, who: Beast, land: Land): boolean {
    if (this.who !== who) {
      return false
    }
    if (who.aloft && this.flight !== null) {
      this.flies(dt, who, land, this.flight)
      return true
    }
    this.flight = null
    const { x, y } = this.wish
    const much = this.s < MOUNT.s ? 0 : Math.min(1, Math.hypot(x, y))
    const wants = Math.atan2(y, x)
    const way = much === 0 ? null : wayRound(land, who, wants, RIDES.ahead)
    who.bears = way !== null && Math.abs(turnTo(wants, way)) < RIDES.turns ? way : null
    who.begin(who.bears === null && who.speed < 2 ? 'watch' : 'walk', 0)
    const pace = Math.max(HABITS[who.kind.plan].run * RIDES.much, RIDES.least)
    if (this.springs && this.s >= MOUNT.s) {
      this.leaps(who, land)
    }
    this.springs = false
    who.go(dt, pace * much, (at) => steps(land, who, at) && !this.shut(at))
    return true
  }

  private readonly shut = (at: Cell): boolean => this.works.blocked(at.col, at.row)

  private leaps(who: Beast, land: Land): void {
    const fast = this.wish.x === 0 && this.wish.y === 0 && who.speed < 8 ? 0 : Math.max(who.speed, RIDES.on)
    const [vx, vy] = [Math.cos(who.yaw) * fast, Math.sin(who.yaw) * fast]
    const s = (2 * RIDES.leaps) / MOVES.pull
    const way = [0.25, 0.5, 0.75, 1].map((k) => offBy(who, vx * s * k, vy * s * k))
    this.flight = { vx, vy, over: stands(land, way[way.length - 1]) && !way.some(this.shut) }
    who.jumps(RIDES.leaps)
    this.works.hands.loose.dust(who, 6)
  }

  private flies(dt: number, who: Beast, land: Land, { vx, vy, over }: { vx: number; vy: number; over: boolean }): void {
    const at = offBy(who, vx * dt, vy * dt)
    if (over || (steps(land, who, at) && !this.shut(at))) {
      who.col = at.col
      who.row = at.row
    }
  }

  /* He is put where its back is now, after it has moved. */
  sits(dt: number): void {
    const { who, afoot: { pilot }, works: { hands, bench: { here } } } = this
    if (who === null) {
      return
    }
    this.s += dt
    hands.ringed = null
    const seat = this.body.seat(who.kind, who.pose)
    const back = Math.sin(who.yaw) > SEAT.turned ? -1 : 1
    const share = smooth(0, 1, Math.min(1, this.s / MOUNT.s))
    const to = { col: who.col + seat.x, row: who.row + back * SEAT.before }
    pilot.col = mix(this.from.col, to.col, share)
    pilot.row = mix(this.from.row, to.row, share)
    const high = who.high + who.up + seat.u - seat.d * SEAT.slant - SEAT.hips + SEAT.above + (to.row - who.row) - here.height(to.col, to.row)
    pilot.climb = Math.max(0.5, mix(this.from.climb, high, share) + Math.sin(share * Math.PI) * MOUNT.hops)
    pilot.stop()
    pilot.turn(Math.cos(who.yaw), Math.sin(who.yaw) * FORE)
  }

  /* Down beside it, where there is ground for his boots; over deep water he swims. */
  private ends(): void {
    const { who, herd, afoot, beasts: { land } } = this
    if (who === null) {
      return
    }
    const places = OFF.far.flatMap((far) => OFF.ways.map((a) => offBy(who, Math.cos(who.yaw + a) * far, Math.sin(who.yaw + a) * far)))
    const { look } = afoot.pilot
    const firm = places.find((at) => stands(land, at) && steps(land, who, at) && !this.shut(at))
    afoot.pilot.put(firm ?? who, null)
    afoot.pilot.turn(Math.cos(look), Math.sin(look))
    if (firm === undefined && land.here.wet(who.col, who.row) >= WET.deep) {
      afoot.springs.ends('sinks', afoot.door, this.works.blocked)
    } else {
      this.works.hands.loose.dust(afoot.pilot, 4)
    }
    if (who.led === this.led) {
      who.led = null
      who.speed = 0
      who.begin('look', FRIGHT.lasts)
    }
    if (herd !== null) {
      herd.leader = null
    }
    this.who = null
    this.herd = null
    this.led = null
  }

  /* Whatever took him from it. */
  leave(): void {
    if (this.who !== null) {
      this.ends()
    }
  }
}
