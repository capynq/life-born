import type { Camera } from '../render/camera'
import { nearImage } from '../render/period'
import { worldKey, type HabitabilityCache, type WorldCandidate } from '../render/planetOverlay'
import type { SavedRef } from '../save/format'
import { isPresent } from '../systems/slots'
import { planetClassLabel } from '../ui/describePlanet'
import { indexOfId } from '../ui/selection'
import type { SimClient } from '../worker/client'
import type { FrameData } from '../worker/protocol'
import type { CivBook } from './civBook'
import type { LifeBook } from './lifeBook'
import { lostAt } from './planetResume'
import type { TourTarget } from './idleTour'
import type { WorldLookup } from './worldLookup'

export const TOUR_WORLD_CHECK_MS = 1000

/* Saved worlds first, then worlds with a civilisation, then worlds with life, then habitable ones. */
const TIER_SAVED = 0
const TIER_CIV = 1
const TIER_LIFE = 2
const TIER_HABITABLE = 3

export interface TourWorldsDeps {
  client: Pick<SimClient, 'latest'>
  camera: Camera
  habitability: Pick<HabitabilityCache, 'worlds'>
  lookup: Pick<WorldLookup, 'worldStateOf' | 'slotAt'>
  saved: { readonly rows: readonly SavedRef[] }
  civs: Pick<CivBook, 'civs'>
  life: Pick<LifeBook, 'aliveRows'>
  /* "the Kelani · among the stars" for a world that holds a civilisation. */
  civLine: (hostId: number, slot: number) => string | undefined
  now: () => number
}

interface Stop {
  starId: number
  slot: number
  tier: number
  x: number
  y: number
}

/* The worlds the idle tour may visit when it is set to: it picks, and leaves the flight to the tour. It keeps its own lap, so the N key's cycle is untouched, and reads only the page's books (no forced habitability pass). */
export class TourWorlds {
  private readonly visited = new Set<string>()
  private readonly stops: Stop[] = []
  private readonly keys = new Set<string>()
  private readonly cands: WorldCandidate[] = []
  private checkedAt = Number.NEGATIVE_INFINITY
  private any = false

  constructor(private readonly d: TourWorldsDeps) {}

  /* Is there some world to visit? Re-read at most once per TOUR_WORLD_CHECK_MS, since the tour asks every tick. */
  has(): boolean {
    const at = this.d.now()
    if (at - this.checkedAt >= TOUR_WORLD_CHECK_MS) {
      this.checkedAt = at
      const frame = this.d.client.latest
      this.any = frame !== null && frame.epoch === 'cosmos' && this.gather(frame).length > 0
    }
    return this.any
  }

  /* The next world of the lap: the best tier not yet visited, nearest the camera; null when none. */
  next(): TourTarget | null {
    const { client, lookup } = this.d
    const frame = client.latest
    if (frame === null || frame.epoch !== 'cosmos') {
      return null
    }
    const stops = this.gather(frame)
    if (stops.length === 0) {
      this.visited.clear()
      return null
    }
    let pick = this.best(stops)
    if (pick === null) {
      this.visited.clear()
      pick = this.best(stops)
    }
    if (pick === null) {
      return null
    }
    this.visited.add(worldKey(pick.starId, pick.slot))
    const at = indexOfId(frame.id, frame.count, pick.starId)
    const planet = lookup.slotAt(frame, at, pick.slot).planet
    if (planet === undefined) {
      return null
    }
    const state = lookup.worldStateOf(planet, frame, at)
    const civ = this.d.civLine(pick.starId, pick.slot)
    const what = civ ?? planetClassLabel(state.cls, state.tempK).toLowerCase()
    return { kind: 'world', key: `w${pick.starId}.${pick.slot}`, caption: `${planet.name} · ${what}`, starId: pick.starId, planetIndex: pick.slot, name: planet.name }
  }

  /* Is the world still there to be shown? False once its star or slot is gone. */
  alive(starId: number, slot: number): boolean {
    const frame = this.d.client.latest
    return frame === null || !lostAt(this.d.lookup, starId, slot, frame)
  }

  private best(stops: readonly Stop[]): Stop | null {
    const { camera } = this.d
    let best: Stop | null = null
    let bestD = Number.POSITIVE_INFINITY
    for (const s of stops) {
      if (this.visited.has(worldKey(s.starId, s.slot))) {
        continue
      }
      const d = Math.hypot(s.x - camera.x, s.y - camera.y)
      if (best === null || s.tier < best.tier || (s.tier === best.tier && d < bestD)) {
        best = s
        bestD = d
      }
    }
    return best
  }

  private gather(frame: FrameData): readonly Stop[] {
    const { saved, civs, life, habitability } = this.d
    this.stops.length = 0
    this.keys.clear()
    for (const ref of saved.rows) {
      if (ref.kind === 'planet') {
        this.add(frame, ref.id, ref.planet, TIER_SAVED)
      }
    }
    for (const info of civs.civs.values()) {
      if (info.homeHost >= 0 && info.slot >= 0) {
        this.add(frame, info.homeHost, info.slot, TIER_CIV)
      }
    }
    for (const row of life.aliveRows) {
      this.add(frame, row.hostId, row.slot, TIER_LIFE)
    }
    for (const c of habitability.worlds(frame, this.cands)) {
      this.add(frame, c.id, c.bestIndex, TIER_HABITABLE)
    }
    return this.stops
  }

  private add(frame: FrameData, starId: number, slot: number, tier: number): void {
    const key = worldKey(starId, slot)
    if (this.keys.has(key)) {
      return
    }
    const at = indexOfId(frame.id, frame.count, starId)
    const { camera, lookup } = this.d
    if (at < 0 || !isPresent(lookup.slotAt(frame, at, slot))) {
      return
    }
    this.keys.add(key)
    this.stops.push({ starId, slot, tier, x: nearImage(frame.x[at], camera.x, frame.period), y: nearImage(frame.y[at], camera.y, frame.period) })
  }
}
