import { Kind } from '../sim/bodies'
import { hostCut, hostMask, hostSystemId, hostsSystem, lostCause, planetStateFor, starLight, systemOfStar, type HostColumns, type PlanetState, type StarLight, type SystemSpec } from '../systems'
import type { KeyValueStorage } from '../ui/onboarding'
import type { Camera } from './camera'
import type { Framebuffer } from './framebuffer'
import { C } from './palette'
import { ring } from './raster'
import type { BodyView } from './view'
import { pairKeepsPlanet, type PairDisplay } from '../systems/pairDisplay'

export const HABITABILITY_INTERVAL_MS = 1000
const MASS_BUCKETS_PER_OCTAVE = 4
const MASS_FLOOR = 1e-6
const MIN_FADE = 0.02
const EDGE_MARGIN_PX = 12
export const OVERLAY_KEY = 'lifeborn.planetOverlay'
export const NO_HABITABLE_WORLDS = 'No habitable worlds yet — give the universe time'

export interface SystemSummary {
  planets: number
  habitable: number
  bestIndex: number
}

export const EMPTY_SUMMARY: SystemSummary = { planets: 0, habitable: 0, bestIndex: -1 }

export type MarkerStyle = 'habitable'

export interface StarFrame extends HostColumns {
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

export function isHabitable(state: Pick<PlanetState, 'inHabitableZone' | 'cls'>): boolean {
  return state.inHabitableZone && (state.cls === 'ocean' || state.cls === 'temperate')
}

export function summarizeSystem(spec: SystemSpec, mass: number, mask = 0, cut = 0, pair: PairDisplay | null = null): SystemSummary {
  const light: StarLight = starLight(mass)
  const centreAU = (light.hzInnerAU + light.hzOuterAU) / 2
  let planets = 0
  let habitable = 0
  let bestIndex = -1
  let bestGap = Number.POSITIVE_INFINITY
  for (let k = 0; k < spec.planets.length; k++) {
    if (lostCause(spec.planets[k], mask, cut) !== null || (pair !== null && !pairKeepsPlanet(pair, spec.planets[k]))) {
      continue
    }
    planets++
    const state = planetStateFor(spec.planets[k], light)
    if (!isHabitable(state)) {
      continue
    }
    habitable++
    const gap = Math.abs(state.aAU - centreAU)
    if (gap < bestGap) {
      bestGap = gap
      bestIndex = k
    }
  }
  if (planets === 0) {
    return EMPTY_SUMMARY
  }
  return { planets, habitable, bestIndex }
}

export function summarizeStar(worldSeed: number, sysId: number, mass: number, mask = 0, cut = 0, pair: PairDisplay | null = null): SystemSummary {
  return summarizeSystem(systemOfStar(worldSeed, sysId), mass, mask, cut, pair)
}

export function markerStyleFor(summary: SystemSummary): MarkerStyle | null {
  return summary.habitable > 0 ? 'habitable' : null
}

export function massBucket(mass: number): number {
  return Math.floor(Math.log2(Math.max(mass, MASS_FLOOR)) * MASS_BUCKETS_PER_OCTAVE)
}

interface CacheEntry {
  bucket: number
  sysId: number
  mask: number
  cut: number
  stage: string
  summary: SystemSummary
  seen: number
}

export class HabitabilityCache {
  private readonly entries = new Map<number, CacheEntry>()
  private nextAt = Number.NEGATIVE_INFINITY
  private generation = 0
  private habitableCount = 0

  constructor(
    private readonly summarize: (starId: number, mass: number, sysId: number, mask: number, cut: number, pair: PairDisplay | null) => SystemSummary,
    private readonly pairOfIndex: (frame: StarFrame, index: number) => PairDisplay | null = () => null,
  ) {}

  get habitableTotal(): number {
    return this.habitableCount
  }

  get(starId: number): SystemSummary | undefined {
    return this.entries.get(starId)?.summary
  }

  refresh(frame: StarFrame, nowMs: number): boolean {
    if (nowMs < this.nextAt) {
      return false
    }
    this.nextAt = nowMs + HABITABILITY_INTERVAL_MS
    this.generation++
    let habitable = 0
    for (let i = 0; i < frame.count; i++) {
      if (!hostsSystem(frame.kind[i], frame.sysId === undefined ? -1 : frame.sysId[i])) {
        continue
      }
      const id = frame.id[i]
      const pair = this.pairOfIndex(frame, i)
      const mass = pair === null ? frame.mass[i] : pair.lightMass
      const stage = pair === null ? '' : pair.stage
      const sysId = hostSystemId(frame, i)
      const mask = hostMask(frame, i)
      const cut = hostCut(frame, i)
      const bucket = massBucket(mass)
      let entry = this.entries.get(id)
      if (entry === undefined) {
        entry = { bucket: Number.NaN, sysId: -1, mask: -1, cut: Number.NaN, stage: '', summary: EMPTY_SUMMARY, seen: 0 }
        this.entries.set(id, entry)
      }
      if (entry.bucket !== bucket || entry.sysId !== sysId || entry.mask !== mask || entry.cut !== cut || entry.stage !== stage) {
        entry.bucket = bucket
        entry.sysId = sysId
        entry.mask = mask
        entry.cut = cut
        entry.stage = stage
        entry.summary = this.summarize(id, mass, sysId, mask, cut, pair)
      }
      entry.seen = this.generation
      habitable += entry.summary.habitable
    }
    for (const [id, entry] of this.entries) {
      if (entry.seen !== this.generation) {
        this.entries.delete(id)
      }
    }
    this.habitableCount = habitable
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
}

function nearestUnvisited(
  candidates: readonly WorldCandidate[],
  cx: number,
  cy: number,
  visited: ReadonlySet<number>,
): WorldCandidate | null {
  let best: WorldCandidate | null = null
  let bestDist = Number.POSITIVE_INFINITY
  for (const c of candidates) {
    if (visited.has(c.id)) {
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
  private readonly visited = new Set<number>()

  next(candidates: readonly WorldCandidate[], cx: number, cy: number): WorldCandidate | null {
    if (candidates.length === 0) {
      this.visited.clear()
      return null
    }
    let pick = nearestUnvisited(candidates, cx, cy, this.visited)
    if (pick === null) {
      this.visited.clear()
      pick = nearestUnvisited(candidates, cx, cy, this.visited)
    }
    if (pick !== null) {
      this.visited.add(pick.id)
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

const MARK: Record<MarkerStyle, { radius: number; colour: number; density: number }> = {
  habitable: { radius: 9, colour: C.grass, density: 1 },
}

export function drawPlanetMarks(fb: Framebuffer, view: BodyView, camera: Camera, cache: HabitabilityCache, fade: number): void {
  if (fade < MIN_FADE) {
    return
  }
  const vw = camera.viewW
  const vh = camera.viewH
  for (let i = 0; i < view.count; i++) {
    if (view.kind[i] !== Kind.Star) {
      continue
    }
    const summary = cache.get(view.id ? view.id[i] : i)
    const style = summary === undefined ? null : markerStyleFor(summary)
    if (style === null) {
      continue
    }
    const sx = camera.worldToScreenX(view.x[i])
    const sy = camera.worldToScreenY(view.y[i])
    if (sx < -EDGE_MARGIN_PX || sx > vw + EDGE_MARGIN_PX || sy < -EDGE_MARGIN_PX || sy > vh + EDGE_MARGIN_PX) {
      continue
    }
    const mark = MARK[style]
    ring(fb, sx, sy, mark.radius - 0.5, mark.radius + 0.5, mark.colour, mark.density * fade)
  }
}
