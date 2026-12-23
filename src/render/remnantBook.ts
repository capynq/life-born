import type { SimEvent } from '../engine/events'
import { EASE, FEED_FROM, JET_HOLD_S, LEVEL_DECADES, SLOW_TURN_S, TORN_GAME_S, TORN_LAMBDA, TORN_WALL_S } from './remnant.constants'
import { NEUTRON_PARTS, neutronParts, neutronTurnS, type NeutronFacts, type NeutronParts } from './remnantLook'
import { TAU } from './remnantPaint'
import { motionStill, motionTime } from './stars'
import { livedTime } from './starTime'

/* What the page remembers about the black holes and neutron stars it draws, on the wall clock less the paused seconds, so that a cause that jumps between two frames never makes the picture jump: a hole's brightness, jets, torn gas and axis and a neutron star's parts all move toward what the facts ask for, and a turn is integrated so its rate can change. The map, the close-up and the card read the same entry, so a body looks the same in all three. A body not drawn for FORGET_S starts at its facts again. */

const FORGET_S = 1
const MAX_STEP_S = 0.1
const MAX_BODIES = 4096
const MAX_EVENTS = 64

export interface HoleSource {
  lambda: number
  jet: boolean
  wind: boolean
  axis: number
}

/* What a hole is drawn with; each strength 0 to 1. */
export interface HoleShown {
  lambda: number
  jet: number
  wind: number
  torn: number
  tornAngle: number
  axis: number
}

export interface NeutronShown extends NeutronParts {
  phase: number
}

interface HoleEntry extends HoleShown {
  seen: number
  level: number
  source: number
}

interface NeutronEntry extends NeutronShown {
  seen: number
  turnS: number
}

interface TornStar {
  angle: number
  game: number
  wall: number
}

/* A signed Eddington ratio on an even scale from -1 to 1, zero for a hole that takes nothing, so a disc whose sense flips fades out and in again. */
export function feedLevel(lambda: number): number {
  const m = Math.abs(lambda)
  return m > 0 ? Math.sign(lambda) * Math.min(1, Math.max(0, 1 + Math.log10(m) / LEVEL_DECADES)) : 0
}

export function lambdaOfLevel(level: number): number {
  return level === 0 ? 0 : Math.sign(level) * Math.pow(10, (Math.abs(level) - 1) * LEVEL_DECADES)
}

function toward(now: number, want: number, up: number, down: number): number {
  return want > now ? Math.min(want, now + up) : Math.max(want, now - down)
}

/* A hole brightens twice as fast as it fades, whichever way its disc turns; one whose sense flips fades to nothing first. */
function towardLevel(now: number, want: number, step: number): number {
  const flips = now * want < 0
  const rate = EASE.level * step * (!flips && Math.abs(want) > Math.abs(now) ? 2 : 1)
  return toward(now, flips ? 0 : want, rate, rate)
}

function angleGap(from: number, to: number): number {
  const d = (to - from) % TAU
  return d > Math.PI ? d - TAU : d < -Math.PI ? d + TAU : d
}

function prune(map: Map<number, { seen: number }>, now: number): void {
  if (map.size < MAX_BODIES) {
    return
  }
  for (const [id, e] of map) {
    if (Math.abs(now - e.seen) > FORGET_S) {
      map.delete(id)
    }
  }
  for (const id of map.keys()) {
    if (map.size < MAX_BODIES) {
      break
    }
    map.delete(id)
  }
}

function remember<T>(map: Map<number, T>, id: number, value: T): void {
  map.delete(id)
  map.set(id, value)
  for (const oldest of map.keys()) {
    if (map.size <= MAX_EVENTS) {
      break
    }
    map.delete(oldest)
  }
}

export class RemnantBook {
  private readonly holes = new Map<number, HoleEntry>()
  private readonly stars = new Map<number, NeutronEntry>()
  private readonly tornStars = new Map<number, TornStar>()
  private readonly jets = new Map<number, number>()
  private game = 0

  get size(): number {
    return this.holes.size + this.stars.size + this.tornStars.size + this.jets.size
  }

  /* A star that dies at a hole and a jet that leaves one are events, not frame columns: remembered here, a second star at the same hole keeps the first one's side while its gas is still there. */
  note(event: SimEvent, wall: number): void {
    const now = livedTime(wall)
    if (event.type === 'blackHoleJet') {
      remember(this.jets, event.id, now)
    } else if (event.type === 'blackHoleCapture' && event.tidal === true) {
      const before = this.tornStars.get(event.holeId)
      const angle = before !== undefined && this.tornNow(before, now) ? before.angle : (event.angle ?? 0)
      remember(this.tornStars, event.holeId, { angle, game: event.time, wall: now })
    }
  }

  /* The sim's clock, once a tick. */
  clock(game: number): void {
    this.game = game
  }

  tornAt(id: number, wall: number): number | null {
    const star = this.tornStars.get(id)
    return star !== undefined && this.tornNow(star, livedTime(wall)) ? star.angle : null
  }

  jetAt(id: number, wall: number): boolean {
    const at = this.jets.get(id)
    const now = livedTime(wall)
    return at !== undefined && now - at < JET_HOLD_S && now >= at
  }

  private tornNow(star: TornStar, wall: number): boolean {
    const age = wall - star.wall
    return age >= 0 && age < TORN_WALL_S[1] && (age < TORN_WALL_S[0] || this.game - star.game < TORN_GAME_S)
  }

  hole(id: number, facts: HoleSource, wall: number): Readonly<HoleShown> {
    const tornAngle = this.tornAt(id, wall)
    const torn = tornAngle === null ? 0 : 1
    const jet = facts.jet || this.jetAt(id, wall) ? 1 : 0
    const wind = facts.wind ? 1 : 0
    const now = livedTime(wall)
    const floor = torn === 1 ? TORN_LAMBDA : jet === 1 ? FEED_FROM : 0
    const lambda = Math.abs(facts.lambda) >= floor ? facts.lambda : facts.lambda < 0 ? -floor : floor
    const level = feedLevel(lambda)
    let e = this.holes.get(id)
    const dt = e === undefined ? 0 : now - e.seen
    if (e === undefined || Math.abs(dt) > FORGET_S) {
      prune(this.holes, now)
      e = { seen: now, level, lambda: lambdaOfLevel(level), jet, wind, torn, tornAngle: tornAngle ?? 0, axis: facts.axis, source: facts.axis }
      this.holes.set(id, e)
      return e
    }
    if (dt <= 0) {
      return e
    }
    const step = Math.min(MAX_STEP_S, dt)
    e.seen = now
    e.level = towardLevel(e.level, level, step)
    e.lambda = lambdaOfLevel(e.level)
    e.jet = toward(e.jet, jet, EASE.rise * step, EASE.fall * step)
    e.wind = toward(e.wind, wind, EASE.rise * step, EASE.fall * step)
    if (tornAngle !== null && e.torn === 0) {
      e.tornAngle = tornAngle
    }
    e.torn = toward(e.torn, torn, EASE.rise * step, EASE.fall * step)
    this.turnAxis(e, facts.axis, dt)
    return e
  }

  /* A hole's axis precesses on the world clock, which at a fast stop would whirl the picture: the drawn one turns with it at EASE.axis at most, and closes on it again when it slows. */
  private turnAxis(e: HoleEntry, axis: number, dt: number): void {
    const moved = angleGap(e.source, axis)
    e.source = axis
    const cap = EASE.axis * dt
    const own = Math.min(cap, Math.max(-cap, moved))
    const left = cap - Math.abs(own)
    const gap = angleGap(e.axis + own, axis)
    e.axis += own + Math.min(left, Math.max(-left, gap))
  }

  /* The hole as it was last drawn. */
  shownHole(id: number): Readonly<HoleShown> | undefined {
    return this.holes.get(id)
  }

  /* The star as it was last drawn. */
  shownNeutron(id: number): Readonly<NeutronShown> | undefined {
    return this.stars.get(id)
  }

  neutron(id: number, facts: NeutronFacts, wall: number, phase0: number): Readonly<NeutronShown> {
    const want = neutronParts(facts)
    const turnS = neutronTurnS(facts)
    const now = livedTime(wall)
    let e = this.stars.get(id)
    const dt = e === undefined ? 0 : now - e.seen
    if (e === undefined || Math.abs(dt) > FORGET_S) {
      prune(this.stars, now)
      e = { ...want, seen: now, turnS, phase: phase0 + ((motionTime(wall) * facts.sense) / turnS) * TAU }
      this.stars.set(id, e)
      return e
    }
    if (dt <= 0) {
      return e
    }
    const step = Math.min(MAX_STEP_S, dt)
    e.seen = now
    for (const part of NEUTRON_PARTS) {
      e[part] = toward(e[part], want[part], EASE.rise * step, EASE.fall * step)
    }
    e.cool = toward(e.cool, want.cool, EASE.fall * step, EASE.fall * step)
    e.turnS = toward(e.turnS, turnS, SLOW_TURN_S * EASE.fall * step, SLOW_TURN_S * EASE.fall * step)
    if (!motionStill()) {
      e.phase = (e.phase + ((facts.sense * step) / e.turnS) * TAU) % TAU
    }
    return e
  }
}

export const remnantBook = new RemnantBook()
