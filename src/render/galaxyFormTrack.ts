import {
  ANGLE_EASE_S,
  CLUMP_LEVELS,
  DISC_ENTER,
  DISC_FIRST,
  DISC_LEAVE,
  FEED_EASE_S,
  HEAVY_LEVELS,
  LEVEL_HOLD,
  LIFE_LEVELS,
  MARK,
  MASS_EASE_S,
  MAX_STEP_S,
  MERGE_EASE_S,
  PLACE_EASE_S,
  PLACE_JUMP,
  PRESENCE_EASE_S,
  READ,
  READ_EASE_GAME_S,
  ROUND_HOLD_Q,
  SHAPE_FADE_S,
  SHAPE_HOLD_S,
  SIZE_EASE_S,
  TIDE,
} from './galaxyForm.constants'
import { formSeedOf, galaxySpecOf, shapeKey, smooth, mix, type GalaxyShape, type GalaxySpec } from './galaxyShape'
import type { GalaxyBody, GalaxyReading } from './galaxyReading'
import { wrapDelta } from '../sim/period'

const NONE_TAKEN: ReadonlySet<number> = new Set()

/* One painted galaxy on the page: the shape it has settled on (and the one it changes from), its eased size, place and tides, and how far its disc has turned. Snapped on first sight, then moved only by time that passes. */
export class FormTrack {
  body: GalaxyBody
  readonly seed: number
  spec: GalaxySpec
  from: GalaxySpec | null = null
  /* How far the change from `from` has gone. */
  fade = 1
  turn = 0
  merge = 0
  partner: number | null = null
  partnerAngle = 0
  feed = 0
  jet = 0
  presence: number
  gone = false
  /* One over the distance to its nearest neighbour (FormTracks), not a number before the first. */
  crowd = Number.NaN
  /* Whether the new shape's sprite is still being made: the change to it waits. */
  awaited = false
  x: number
  y: number
  private reading: GalaxyReading
  private readAt = Number.NaN
  private heldS = SHAPE_HOLD_S
  private logR: number
  private logMass: number
  private angle: number
  private q: number
  private offX = 0
  private offY = 0

  constructor(body: GalaxyBody, reading: GalaxyReading, gameTime: number, presence: number, worldSeed = 0, readonly id = body.key, taken: ReadonlySet<number> = NONE_TAKEN) {
    this.body = body
    let seed = formSeedOf(body.seedOf, worldSeed)
    while (taken.has(seed)) {
      seed = formSeedOf(seed, worldSeed)
    }
    this.seed = seed
    this.reading = { ...reading }
    this.readAt = gameTime
    this.spec = galaxySpecOf(this.seed, firstShape(reading))
    this.presence = presence
    this.x = body.x
    this.y = body.y
    this.logR = Math.log(Math.max(1e-6, body.r))
    this.logMass = Math.log(Math.max(1, body.mass))
    const lie = frameOfMoments(reading.xx, reading.yy, reading.xy)
    this.angle = lie.angle
    this.q = ballQ(lie.q)
    this.feed = Math.abs(reading.feed)
    this.jet = reading.jet ? 1 : 0
  }

  get radius(): number {
    return Math.exp(this.logR)
  }

  get mass(): number {
    return Math.exp(this.logMass)
  }

  get axis(): number {
    return this.reading.axis
  }

  /* The tilt and lie of one of its shapes: a disc keeps its seed's own, a ball the one its stars show. */
  lieOf(spec: GalaxySpec): { q: number; angle: number } {
    return spec.disc > 0 ? { q: spec.tilt, angle: spec.angle } : { q: this.q, angle: this.angle }
  }

  /* Takes a new reading, eased over the game time since the last. */
  read(next: GalaxyReading, gameTime: number): void {
    const dt = Number.isNaN(this.readAt) ? 0 : Math.max(0, gameTime - this.readAt)
    this.readAt = gameTime
    const k = 1 - Math.exp(-dt / READ_EASE_GAME_S)
    const r = this.reading
    r.spin = mix(r.spin, next.spin, k)
    r.life = mix(r.life, next.life, k)
    r.clump = mix(r.clump, next.clump, k)
    r.age = mix(r.age, next.age, k)
    r.heavy = mix(r.heavy, next.heavy, k)
    r.omega = mix(r.omega, next.omega, k)
    r.xx = next.xx
    r.yy = next.yy
    r.xy = next.xy
    r.feed = next.feed
    r.jet = next.jet
    r.axis = next.axis
  }

  /* One frame of dt wall seconds, of which the disc turns turnDt (none while time stands still). */
  step(body: GalaxyBody, dtIn: number, turnDt: number, period: number): void {
    const dt = Math.min(MAX_STEP_S, Math.max(0, dtIn))
    this.place(body, dt, period)
    this.body = body
    this.settle(dt)
    this.logR = easeLog(this.logR, body.r, dt, SIZE_EASE_S)
    this.logMass = easeLog(this.logMass, Math.max(1, body.mass), dt, MASS_EASE_S)
    this.lie(dt)
    this.feed += (Math.abs(this.reading.feed) - this.feed) * easeShare(dt, FEED_EASE_S)
    this.jet += ((this.reading.jet ? 1 : 0) - this.jet) * easeShare(dt, FEED_EASE_S)
    this.turn += this.spec.hand * this.reading.omega * turnDt
    this.presence = Math.min(1, Math.max(0, this.presence + ((this.gone ? -1 : 1) * dt) / PRESENCE_EASE_S))
  }

  /* The middle follows its halo; when the halo is another one, the picture slides over instead of jumping. */
  private place(body: GalaxyBody, dt: number, period: number): void {
    const dx = period > 0 ? wrapDelta(body.x - this.body.x, period) : body.x - this.body.x
    const dy = period > 0 ? wrapDelta(body.y - this.body.y, period) : body.y - this.body.y
    if (Math.hypot(dx, dy) > PLACE_JUMP * this.radius) {
      this.offX -= dx
      this.offY -= dy
    }
    const left = 1 - easeShare(dt, PLACE_EASE_S)
    this.offX *= left
    this.offY *= left
    this.x = body.x + this.offX
    this.y = body.y + this.offY
  }

  private settle(dt: number): void {
    if (this.fade < 1) {
      if (this.fade === 0 && this.awaited) {
        return
      }
      this.fade = Math.min(1, this.fade + dt / SHAPE_FADE_S)
      if (this.fade >= 1) {
        this.from = null
      }
      return
    }
    this.heldS += dt
    if (this.heldS < SHAPE_HOLD_S) {
      return
    }
    const next = nextShape(this.spec.shape, this.reading)
    if (shapeKey(next) === shapeKey(this.spec.shape) && next.old === this.spec.shape.old) {
      return
    }
    this.from = this.spec
    this.spec = galaxySpecOf(this.seed, next)
    this.fade = 0
    this.heldS = 0
  }

  /* A ball's position angle eases toward its stars', the nearer way round a half turn, and holds still as they grow round (where it is noise). */
  private lie(dt: number): void {
    const f = frameOfMoments(this.reading.xx, this.reading.yy, this.reading.xy)
    const target = f.angle + Math.PI * Math.round((this.angle - f.angle) / Math.PI)
    const grip = Math.min(1, Math.max(0, (ROUND_HOLD_Q - f.q) / ROUND_HOLD_Q))
    const k = easeShare(dt, ANGLE_EASE_S)
    this.angle += (target - this.angle) * k * grip
    this.q += (ballQ(f.q) - this.q) * k
  }

  /* The tide of the partner found this frame, or null: an old partner is let go of before a new one pulls. */
  tide(found: Tide | null, dt: number): void {
    if (this.partner === null && found !== null) {
      this.partner = found.id
    }
    const same = found !== null && found.id === this.partner
    if (same) {
      this.partnerAngle = found.angle
    }
    this.merge += ((same ? found.pull : 0) - this.merge) * easeShare(Math.min(MAX_STEP_S, Math.max(0, dt)), MERGE_EASE_S)
    if (!same && this.merge < TIDE.shown) {
      this.partner = null
    }
  }
}

const ballQ = (q: number): number => mix(0.72, 1, smooth(READ.round[0], READ.round[1], q))

export function firstShape(r: GalaxyReading): GalaxyShape {
  const disc = Math.abs(r.spin) > DISC_FIRST
  return shapeOf(disc ? (r.spin > 0 ? 1 : -1) : 0, Math.round(r.life * LIFE_LEVELS), Math.round(r.clump * CLUMP_LEVELS), Math.round(r.heavy * HEAVY_LEVELS), r.age > 0.5)
}

/* A disc has no clouds and a smooth ball no new stars, so what cannot be seen makes no new picture. */
function shapeOf(hand: -1 | 0 | 1, life: number, clump: number, heavy: number, old: boolean): GalaxyShape {
  return { hand, life: hand === 0 && clump === 0 ? 0 : life, clump: hand === 0 ? clump : 0, heavy, old: old ? 1 : 0 }
}

/* The shape a reading moves to from the one held: a disc is entered at DISC_ENTER and left at DISC_LEAVE, and a level moves only once its value is well past the edge. */
export function nextShape(held: GalaxyShape, r: GalaxyReading): GalaxyShape {
  const kept = held.hand !== 0 && r.spin * held.hand >= DISC_LEAVE
  const hand = kept ? held.hand : Math.abs(r.spin) >= DISC_ENTER ? (r.spin > 0 ? 1 : -1) : 0
  const level = (now: number, value: number, levels: number): number => (Math.abs(value * levels - now) > 0.5 + LEVEL_HOLD ? Math.round(value * levels) : now)
  const smoothBall = held.hand === 0 && held.clump === 0
  const clump = held.hand === 0 ? level(held.clump, r.clump, CLUMP_LEVELS) : Math.round(r.clump * CLUMP_LEVELS)
  const life = smoothBall ? Math.round(r.life * LIFE_LEVELS) : level(held.life, r.life, LIFE_LEVELS)
  return shapeOf(hand, life, clump, level(held.heavy, r.heavy, HEAVY_LEVELS), level(held.old, r.age, 1) === 1)
}

/* Share of the remaining gap closed in dt for an ease that covers about 95% in easeS. */
export function easeShare(dt: number, easeS: number): number {
  return 1 - Math.exp((-3 * dt) / easeS)
}

/* One step of the size ease in log space: never overshoots and moves monotonically toward the target. */
export function easeLog(logNow: number, target: number, dt: number, easeS: number): number {
  return logNow + (Math.log(Math.max(1e-9, target)) - logNow) * easeShare(dt, easeS)
}

/* Position angle and axis ratio of a second-moment tensor. */
export function frameOfMoments(xx: number, yy: number, xy: number): { angle: number; q: number } {
  const half = (xx + yy) / 2
  const spread = Math.sqrt(Math.max(0, ((xx - yy) / 2) ** 2 + xy * xy))
  const major = half + spread
  const minor = Math.max(0, half - spread)
  return { angle: 0.5 * Math.atan2(2 * xy, xx - yy), q: major > 0 ? Math.sqrt(minor / major) : 1 }
}

export interface Tide {
  id: number
  pull: number
  angle: number
}

type Heavy = Pick<FormTrack, 'id' | 'x' | 'y' | 'radius' | 'mass'>

/* The strongest tide on a galaxy from the others, or null. */
export function tideOn(t: Heavy, others: Iterable<Heavy>, period = 0): Tide | null {
  let best: Tide | null = null
  for (const o of others) {
    const reach = (t.radius + o.radius) * TIDE.far
    const dx = period > 0 ? wrapDelta(o.x - t.x, period) : o.x - t.x
    const dy = period > 0 ? wrapDelta(o.y - t.y, period) : o.y - t.y
    if (o.id === t.id || Math.abs(dx) > reach || Math.abs(dy) > reach) {
      continue
    }
    const pull = (1 - smooth(TIDE.near, TIDE.far, Math.hypot(dx, dy) / (t.radius + o.radius))) * smooth(TIDE.mass[0], TIDE.mass[1], o.mass / t.mass)
    if (pull > TIDE.shown && (best === null || pull > best.pull)) {
      best = { id: o.id, pull, angle: Math.atan2(dy, dx) }
    }
  }
  return best
}

/* The radius on screen: its own, but never under a small mark whose size still tells its mass, and never past half the way to its neighbour (`gap`, world units). */
export function markRadius(worldPx: number, mass: number, gapPx: number): number {
  const mark = Math.min(gapPx * MARK.gap, MARK.base + MARK.dwarf * smooth(MARK.dwarfMass[0], MARK.dwarfMass[1], mass) + MARK.giant * smooth(MARK.giantMass[0], MARK.giantMass[1], mass))
  return Math.pow(worldPx ** MARK.blend + mark ** MARK.blend, 1 / MARK.blend)
}
