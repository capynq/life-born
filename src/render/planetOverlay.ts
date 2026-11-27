import { Kind } from '../sim/bodies'
import { hostCut, hostForming, hostMask, hostSystemId, hostTraits, type HostColumns, type PlanetState, type StarLight } from '../systems'
import { ageHost, EMPTY_SUMMARY, hostTimeOf, type SystemSummary } from '../systems/habitability'
import type { KeyValueStorage } from '../ui/onboarding'
import type { Framebuffer } from './framebuffer'
import { C } from './palette'
import { ring } from './raster'
import type { PairDisplay } from '../systems/pairDisplay'
import { hostClimate, type HandColumns } from '../systems/handRows'

export {
  EMPTY_SUMMARY,
  habitabilityLight,
  habitabilityOf,
  isHabitable,
  summarizeStar,
  summarizeSystem,
  type SystemSummary,
} from '../systems/habitability'

export const HABITABILITY_INTERVAL_MS = 1000
const HABITABLE_RING_GAP_PX = 6
const HABITABLE_RING_DENSITY = 0.6
export const OVERLAY_KEY = 'lifeborn.planetOverlay'
export const NO_HABITABLE_WORLDS = 'No habitable worlds yet · give the universe time'
export const NO_HABITABLE_NOW = 'No habitable world right now'
export const ONLY_HABITABLE_WORLD = 'This is the only habitable world so far'

export interface StarFrame extends HostColumns, HandColumns {
  count: number
  kind: ArrayLike<number>
  mass: ArrayLike<number>
  x: ArrayLike<number>
  y: ArrayLike<number>
  id: ArrayLike<number>
  pairStage?: ArrayLike<number> | undefined
  pairMassA?: ArrayLike<number> | undefined
  pairMassB?: ArrayLike<number> | undefined
  pairSep?: ArrayLike<number> | undefined
  age?: ArrayLike<number> | undefined
  flags?: ArrayLike<number> | undefined
}

export interface WorldCandidate {
  id: number
  x: number
  y: number
  bestIndex: number
}

export const HABITABLE_HOLD_MS = 10000

export class HabitableHold {
  private lastSeen = Number.NEGATIVE_INFINITY

  constructor(private readonly holdMs: number = HABITABLE_HOLD_MS) {}

  update(total: number, nowMs: number): boolean {
    if (total > 0) {
      this.lastSeen = nowMs
    }
    return nowMs - this.lastSeen < this.holdMs
  }
}

export function habitabilityLostNote(state: Pick<PlanetState, 'aAU'>, light: Pick<StarLight, 'hzInnerAU' | 'hzOuterAU'>): string {
  if (state.aAU < light.hzInnerAU) {
    return 'its star brightened'
  }
  return state.aAU > light.hzOuterAU ? 'its star dimmed' : ''
}

interface CacheEntry {
  light: number
  sysId: number
  mask: number
  cut: number
  forming: number
  traits: number
  climate: number
  stage: string
  summary: SystemSummary
  seen: number
}

export class HabitabilityCache {
  private readonly entries = new Map<number, CacheEntry>()
  private nextAt = Number.NEGATIVE_INFINITY
  private generation = 0
  private habitableCount = 0
  private markedCount = 0

  constructor(
    private readonly summarize: (starId: number, mass: number, sysId: number, mask: number, cut: number, pair: PairDisplay | null, forming: number, traits: number, climate: number) => SystemSummary,
    private readonly pairOfIndex: (frame: StarFrame, index: number) => PairDisplay | null = () => null,
  ) {}

  get habitableTotal(): number {
    return this.habitableCount
  }

  get markedStars(): number {
    return this.markedCount
  }

  get(starId: number): SystemSummary | undefined {
    return this.entries.get(starId)?.summary
  }

  refresh(frame: StarFrame, nowMs: number, force = false): boolean {
    if (nowMs < this.nextAt && !force) {
      return false
    }
    this.nextAt = nowMs + HABITABILITY_INTERVAL_MS
    this.generation++
    let habitable = 0
    let marked = 0
    for (let i = 0; i < frame.count; i++) {
      if (frame.kind[i] !== Kind.Star) {
        continue
      }
      const id = frame.id[i]
      const pair = this.pairOfIndex(frame, i)
      const host = ageHost(frame.mass[i], pair, hostTimeOf(frame, i))
      const stage = pair === null ? '' : pair.stage
      const sysId = hostSystemId(frame, i)
      const mask = hostMask(frame, i)
      const cut = hostCut(frame, i)
      const forming = hostForming(frame, i)
      const traits = hostTraits(frame, i)
      const climate = hostClimate(frame, i)
      const light = host.pair === null ? host.mass : host.pair.lum
      let entry = this.entries.get(id)
      if (entry === undefined) {
        entry = { light: Number.NaN, sysId: -1, mask: -1, cut: Number.NaN, forming: -1, traits: -1, climate: -1, stage: '', summary: EMPTY_SUMMARY, seen: 0 }
        this.entries.set(id, entry)
      }
      if (entry.light !== light || entry.sysId !== sysId || entry.mask !== mask || entry.cut !== cut || entry.forming !== forming || entry.traits !== traits || entry.climate !== climate || entry.stage !== stage) {
        entry.light = light
        entry.sysId = sysId
        entry.mask = mask
        entry.cut = cut
        entry.forming = forming
        entry.traits = traits
        entry.climate = climate
        entry.stage = stage
        entry.summary = this.summarize(id, host.mass, sysId, mask, cut, host.pair, forming, traits, climate)
      }
      entry.seen = this.generation
      habitable += entry.summary.habitable
      marked += entry.summary.habitable > 0 ? 1 : 0
    }
    for (const [id, entry] of this.entries) {
      if (entry.seen !== this.generation) {
        this.entries.delete(id)
      }
    }
    this.habitableCount = habitable
    this.markedCount = marked
    return true
  }

  candidates(frame: StarFrame, out: WorldCandidate[]): WorldCandidate[] {
    out.length = 0
    for (let i = 0; i < frame.count; i++) {
      if (frame.kind[i] !== Kind.Star) {
        continue
      }
      const summary = this.get(frame.id[i])
      if (summary === undefined || summary.habitable === 0) {
        continue
      }
      out.push({ id: frame.id[i], x: frame.x[i], y: frame.y[i], bestIndex: summary.bestIndex })
    }
    return out
  }

  worlds(frame: StarFrame, out: WorldCandidate[]): WorldCandidate[] {
    out.length = 0
    for (let i = 0; i < frame.count; i++) {
      if (frame.kind[i] !== Kind.Star) {
        continue
      }
      const summary = this.get(frame.id[i])
      if (summary === undefined || summary.habitable === 0) {
        continue
      }
      for (const index of summary.worlds ?? [summary.bestIndex]) {
        out.push({ id: frame.id[i], x: frame.x[i], y: frame.y[i], bestIndex: index })
      }
    }
    return out
  }
}

export const worldKey = (starId: number, planetIndex: number): string => `${starId}:${planetIndex}`

function nearestUnvisited(
  candidates: readonly WorldCandidate[],
  cx: number,
  cy: number,
  visited: ReadonlySet<string>,
  skip: string | null,
): WorldCandidate | null {
  let best: WorldCandidate | null = null
  let bestDist = Number.POSITIVE_INFINITY
  for (const c of candidates) {
    const key = worldKey(c.id, c.bestIndex)
    if (key === skip || visited.has(key)) {
      continue
    }
    const d = (c.x - cx) * (c.x - cx) + (c.y - cy) * (c.y - cy)
    if (d < bestDist) {
      bestDist = d
      best = c
    }
  }
  return best
}

export class WorldCycle {
  private readonly visited = new Set<string>()

  next(candidates: readonly WorldCandidate[], cx: number, cy: number, skip: string | null = null): WorldCandidate | null {
    if (candidates.length === 0) {
      this.visited.clear()
      return null
    }
    if (skip !== null) {
      this.visited.add(skip)
    }
    let pick = nearestUnvisited(candidates, cx, cy, this.visited, skip)
    if (pick === null) {
      this.visited.clear()
      pick = nearestUnvisited(candidates, cx, cy, this.visited, skip)
    }
    if (pick !== null) {
      this.visited.add(worldKey(pick.id, pick.bestIndex))
    }
    return pick
  }
}

export class OverlayPrefs {
  private on: boolean

  constructor(private readonly store: KeyValueStorage) {
    this.on = store.get(OVERLAY_KEY) === 'on'
  }

  get enabled(): boolean {
    return this.on
  }

  toggle(): boolean {
    this.on = !this.on
    this.store.set(OVERLAY_KEY, this.on ? 'on' : 'off')
    return this.on
  }
}

export function drawHabitableRing(fb: Framebuffer, sx: number, sy: number, starPx: number, fade: number): void {
  const r = starPx + HABITABLE_RING_GAP_PX
  ring(fb, sx, sy, r - 0.5, r + 0.5, C.grass, HABITABLE_RING_DENSITY * fade)
}
