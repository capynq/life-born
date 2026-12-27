import { clamp } from '../../base/math'
import type { Blocked } from '../footing'
import { FORE, WET } from '../ground/ground.constants'
import type { Here } from '../here'
import type { Pilot } from '../pilot/pilot'
import { EDGE } from '../pilot/pilot.constants'
import { LEAP } from '../../leap/leap.constants'
import { fast, Swing, type End } from '../../line/swing'
import { CAUGHT, LOST } from '../../yonder/yonder.constants'
import { LINE, RIDE, SKID } from './line.constants'

interface Push { x: number; y: number }

/* What there is to see and hear of it: he strikes the water and goes on, scrapes the ground, comes down, or is there. */
export interface Trail {
  skips(hard: number): void
  scrapes(fast: number): void
  lands(hard: number): void
  /* A wall stops him, so fast. */
  hits(fast: number): void
}

/* How it ended: on his feet, in deep water, or over the cleft with nothing under him. */
export type Ends = 'stands' | 'sinks' | 'slips'

/* He himself on the rope and after it: a body with a height over the sea. On the rope he swings about what holds him; let go he flies on as fast as he was, and comes down in a skid, or skips over water as a flat stone does. Places are in cells across, and deep as wide. */
export class Ride {
  is: 'rests' | 'roped' | 'flies' | 'skids' = 'rests'
  swing: Swing | null = null
  readonly me: End = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, mass: 1 }
  private reel = 0
  private stuck = 0
  private skipped = 0
  /* How heavily he falls now. */
  private falls: number = RIDE.falls

  constructor(private readonly here: Here, private readonly pilot: Pilot, private readonly trail: Trail) {}

  get on(): boolean {
    return this.is !== 'rests'
  }

  get speed(): number {
    return Math.hypot(this.me.vx, this.me.vy)
  }

  /* The hook has bitten something that stands at a place, `up` over the sea. */
  ropes(col: number, row: number, up: number): void {
    const { me, pilot, here } = this
    if (!this.on) {
      this.lift()
    }
    const x = col
    const y = row / FORE
    const share = clamp(Math.hypot(x - me.x, y - me.y) / RIDE.whole, 0.4)
    if (this.is !== 'flies') {
      me.vz = Math.max(me.vz, RIDE.up * share)
    }
    const foot = here.height(col, row)
    this.swing = new Swing(fast(x, y, Math.max(up, foot + RIDE.hangs * share)), me, 0)
    this.swing.long = this.swing.apart
    this.is = 'roped'
    this.reel = 0
    this.stuck = 0
    this.skipped = 0
    pilot.goal = null
  }

  /* From his feet, or out of a leap, as fast as he goes. */
  private lift(): void {
    const { me, pilot, here } = this
    const aloft = pilot.climb > 0 || pilot.aloft
    Object.assign(me, { x: pilot.col, y: pilot.row / FORE, z: here.height(pilot.col, pilot.row) + pilot.climb, vx: pilot.vx, vy: pilot.vy, vz: aloft ? pilot.lift * LEAP.rise : 0 })
  }

  /* Off where he cannot walk down, a way he pushes: into the sea, or down a step that is too high. */
  hops({ x, y }: Push): void {
    this.lift()
    Object.assign(this.me, { vx: x * RIDE.hops, vy: y * RIDE.hops, vz: RIDE.up })
    this.is = 'flies'
    this.swing = null
    this.falls = RIDE.falls
    this.skipped = 0
    this.pilot.goal = null
  }

  /* The key is up: from now on he flies. */
  lets(): void {
    if (this.is === 'roped') {
      this.is = 'flies'
      this.swing = null
      this.falls = RIDE.falls
    }
  }

  stops(): void {
    this.is = 'rests'
    this.swing = null
    this.pilot.climb = 0
    this.pilot.aloft = false
    this.pilot.bend = 0
  }

  /* One step of time. Null while it goes on. `pull`: of this world. */
  step(dt: number, push: Push, pull: number, blocked: Blocked): Ends | null {
    const { swing } = this
    if (this.is === 'skids') {
      return this.skid(dt, blocked)
    }
    if (swing !== null) {
      this.draw(dt, push, swing)
      this.me.vz -= pull * RIDE.pull * dt
      swing.pull(dt, this.reel, RIDE.least, LINE.far)
    } else {
      this.steer(dt, push)
      this.me.vz -= pull * this.falls * dt
    }
    this.caps()
    const went = this.move(dt, blocked)
    this.me.z += this.me.vz * dt
    if (swing !== null) {
      this.holds(dt, swing, went, pull, blocked)
    }
    const end = this.meets()
    this.shows(dt)
    return end
  }

  /* The keys on the rope: to what holds him and away from it is the reel, across it is the swing. */
  private draw(dt: number, { x, y }: Push, swing: Swing): void {
    const { me } = this
    const [dx, dy] = [swing.far.x - me.x, swing.far.y - me.y]
    const d = Math.hypot(dx, dy) || 1
    const [nx, ny] = [dx / d, dy / d]
    const to = x * nx + y * ny
    const wants = to < -0.5 ? -RIDE.out : RIDE.in * (1 + (RIDE.keen - 1) * Math.max(0, to))
    this.reel += (wants - this.reel) * (1 - Math.exp(-dt * RIDE.eases))
    const over = x * -ny + y * nx
    me.vx -= ny * over * RIDE.side * dt
    me.vy += nx * over * RIDE.side * dt
  }

  private steer(dt: number, { x, y }: Push): void {
    if (x === 0 && y === 0) {
      return
    }
    const v = Math.max(LEAP.stand, this.speed)
    const k = 1 - Math.exp(-dt * RIDE.steer)
    this.me.vx += (x * v - this.me.vx) * k
    this.me.vy += (y * v - this.me.vy) * k
  }

  private caps(): void {
    const { me } = this
    const v = Math.hypot(me.vx, me.vy, me.vz)
    if (v > RIDE.most) {
      const k = RIDE.most / v
      me.vx *= k
      me.vy *= k
      me.vz *= k
    }
  }

  private free(x: number, y: number, blocked: Blocked): boolean {
    const g = this.here.ground
    const row = y * FORE
    return g !== null && x >= EDGE.x && row >= EDGE.top && x <= g.w - EDGE.x && row <= g.h - EDGE.foot && this.here.deep(x, row) <= this.me.z + LEAP.ledge && !blocked(x, row)
  }

  /* On, or along what is in the way. True where nothing was. */
  private move(dt: number, blocked: Blocked): boolean {
    const { me } = this
    const [x, y] = [me.x + me.vx * dt, me.y + me.vy * dt]
    if (this.free(x, y, blocked)) {
      me.x = x
      me.y = y
      return true
    }
    const was = { x: me.vx, y: me.vy }
    if (this.free(x, me.y, blocked)) {
      me.x = x
      me.vy = 0
    } else if (this.free(me.x, y, blocked)) {
      me.y = y
      me.vx = 0
    } else {
      me.vx = 0
      me.vy = 0
    }
    this.trail.hits(Math.hypot(was.x - me.vx, was.y - me.vy))
    return false
  }

  /* The rope has an end: he is brought back to it, up a wall if one is in the way. He lets go of himself where he is there, or gets no nearer. */
  private holds(dt: number, swing: Swing, went: boolean, pull: number, blocked: Blocked): void {
    const { me } = this
    const by = swing.short()
    if (by !== null) {
      me.z += by.b.z
      if (this.free(me.x + by.b.x, me.y + by.b.y, blocked)) {
        me.x += by.b.x
        me.y += by.b.y
      }
      swing.gives()
    }
    if (!went) {
      me.vz = Math.max(me.vz, RIDE.wall)
    }
    const d = Math.hypot(swing.far.x - me.x, swing.far.y - me.y)
    this.stuck = went || this.reel < 0 ? 0 : this.stuck + dt
    if (d < RIDE.least || this.stuck > RIDE.stuck) {
      this.arrives(swing, pull)
    }
  }

  /* There: a bound that brings him down on it. */
  private arrives({ far }: Swing, pull: number): void {
    const { me, here } = this
    const g = pull * RIDE.lands
    me.vz = Math.min(RIDE.vaults, g * RIDE.over)
    const high = Math.max(0, me.z - here.deep(far.x, far.y * FORE))
    const lasts = (me.vz + Math.sqrt(me.vz * me.vz + 2 * g * high)) / g
    me.vx = (far.x - me.x) / lasts
    me.vy = (far.y - me.y) / lasts
    this.lets()
    this.falls = RIDE.lands
  }

  /* What is under him: over the cleft nothing but the rope. */
  private meets(): Ends | null {
    const { me, here } = this
    const [col, row] = [me.x, me.y * FORE]
    const under = Math.max(CAUGHT, here.deep(col, row))
    if (me.z > under || (me.vz > 0 && me.z > under - 1)) {
      return null
    }
    const fell = -me.vz
    me.z = under
    me.vz = Math.max(0, me.vz)
    const wet = here.wet(col, row)
    if (this.is === 'roped') {
      this.skims(wet, fell)
      return null
    }
    if (under <= LOST) {
      return 'slips'
    }
    if (wet > WET.land && this.speed > SKID.skips && fell < SKID.falls && this.skipped < SKID.times) {
      this.skipped++
      me.vx *= SKID.keeps
      me.vy *= SKID.keeps
      me.vz = Math.max(SKID.up, fell * SKID.bounces)
      this.trail.skips(fell)
      return null
    }
    if (wet >= WET.deep) {
      return 'sinks'
    }
    this.trail.lands(fell)
    return this.down()
  }

  /* On the rope he only grazes it, and it throws him up a little. */
  private skims(wet: number, fell: number): void {
    const { me } = this
    if (fell < 12) {
      me.vz = Math.max(me.vz, 0)
      return
    }
    me.vz = fell * (wet > WET.land ? SKID.bounces : 0.4)
    if (wet > WET.land) {
      this.trail.skips(fell)
    } else {
      this.trail.scrapes(this.speed)
    }
  }

  private down(): Ends | null {
    if (this.speed < SKID.least) {
      return 'stands'
    }
    this.is = 'skids'
    return null
  }

  /* On his heels and one hand until it is spent, or off a ledge into the air again. */
  private skid(dt: number, blocked: Blocked): Ends | null {
    const { me, here } = this
    const v = this.speed
    const wet = here.wet(me.x, me.y * FORE)
    const next = Math.max(0, v - (wet > WET.land ? SKID.wades : SKID.holds) * dt)
    if (next < SKID.ends) {
      this.shows(dt)
      return 'stands'
    }
    me.vx *= next / v
    me.vy *= next / v
    this.move(dt, blocked)
    const [col, row] = [me.x, me.y * FORE]
    const under = here.deep(col, row)
    if (under < me.z - SKID.over || here.wet(col, row) >= WET.deep) {
      this.is = 'flies'
      me.vz = 0
    } else {
      me.z = under
      this.trail.scrapes(next)
    }
    this.shows(dt)
    return null
  }

  /* Him, as the rest of the ground knows him. */
  private shows(dt: number): void {
    const { me, pilot, here } = this
    pilot.col = me.x
    pilot.row = me.y * FORE
    pilot.vx = me.vx
    pilot.vy = me.vy
    pilot.climb = Math.max(this.is === 'skids' ? 0 : 0.01, me.z - here.height(pilot.col, pilot.row))
    pilot.lift = me.vz / LEAP.rise
    pilot.aloft = this.is !== 'skids'
    pilot.gait = 0
    pilot.nay = 0
    pilot.bend = this.is === 'skids' ? Math.min(1, pilot.bend + dt * 12) : 0
    if (this.speed > 12) {
      pilot.turn(me.vx, me.vy * FORE)
    }
  }
}
