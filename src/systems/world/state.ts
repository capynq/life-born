import { civDraw } from '../../engine/civClock'
import { hash32 } from '../../sim/rng'
import { numbersDigest } from '../civ/digest'
import { NO_CITY, NONE, WORLD } from './config'
import type { City, WorldState } from './types'

const R = WORLD.regions
const SCALE = 1 / 4294967296

/* A fresh world for one civ on one land. Nothing ticks until the script's founding row arrives. */
export function createWorldState(seed: number, civ: number, ice = false): WorldState {
  return {
    seed,
    civ,
    ice: ice ? 1 : 0,
    year: -1,
    ticks: 0,
    stageTicks: 0,
    gridStart: -1,
    gridStep: 0,
    gridNext: -1,
    evStep: 0,
    evNext: -1,
    evEnd: -1,
    era: 0,
    stage: -1,
    row: [],
    queue: [],
    owner: new Uint8Array(R).fill(NONE),
    culture: new Uint8Array(R).fill(NONE),
    settled: new Uint8Array(R),
    pop: new Float64Array(R),
    devast: new Float64Array(R),
    city: new Uint16Array(R).fill(NO_CITY),
    takenAt: new Float64Array(R).fill(-1),
    member: new Uint8Array(R).fill(NONE),
    joinedAt: new Float64Array(R).fill(-1),
    sickAt: new Float64Array(R).fill(-1),
    hungerAt: new Float64Array(R).fill(-1),
    fedAt: new Float64Array(R).fill(-1),
    countries: [],
    cities: [],
    wars: [],
    log: [],
    blights: [],
    snaps: { era: [], keys: [], every: WORLD.snapEvery, lastKey: 0 },
    fallAt: -1,
    nextCity: 0,
    peakCities: 0,
  }
}

/* A keyed uniform in (0, 1) for (seed, civ, entity, tick year, salt): it never depends on how ticks were grouped. */
export function draw(s: WorldState, entity: number, year: number, salt: number): number {
  return (civDraw(s.seed, hash32(s.civ, entity), year, salt) + 0.5) * SCALE
}

export function cityById(s: WorldState, id: number): City | undefined {
  const list = s.cities
  let lo = 0
  let hi = list.length - 1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    const v = list[mid].id
    if (v === id) {
      return list[mid]
    }
    if (v < id) {
      lo = mid + 1
    } else {
      hi = mid - 1
    }
  }
  return undefined
}

/* Whether the world is in the dark years after a Fall. */
export function inDark(s: WorldState, year: number): boolean {
  return s.fallAt >= 0 && year - s.fallAt < WORLD.darkYears
}

export function addLog(s: WorldState, year: number, kind: number, a: number, b = -1, region = -1): void {
  s.log.push([year, kind, a, b, region])
  if (s.log.length > WORLD.logRows) {
    s.log.shift()
  }
}

const TYPED = ['owner', 'culture', 'settled', 'pop', 'devast', 'city', 'takenAt', 'member', 'joinedAt', 'sickAt', 'hungerAt', 'fedAt'] as const

export type WorldExport = Record<string, unknown>

/* The one serialisation: the save and the digest both read it, so nothing can sit in one and not the other. */
export function exportWorld(s: WorldState): WorldExport {
  const out: WorldExport = {}
  for (const [key, value] of Object.entries(s)) {
    out[key] = ArrayBuffer.isView(value) ? Array.from(value as unknown as ArrayLike<number>) : value
  }
  return JSON.parse(JSON.stringify(out)) as WorldExport
}

export function importWorld(data: WorldExport): WorldState {
  const s = JSON.parse(JSON.stringify(data)) as Record<string, unknown>
  const fresh = createWorldState(0, 0) as unknown as Record<string, unknown>
  for (const key of TYPED) {
    const make = fresh[key] as Uint8Array
    s[key] = new (make.constructor as Uint8ArrayConstructor)(s[key] as number[])
  }
  return s as unknown as WorldState
}

export function worldDigest(s: WorldState): string {
  const text = JSON.stringify(exportWorld(s))
  const codes: number[] = []
  for (let i = 0; i < text.length; i += 4) {
    codes.push(text.charCodeAt(i) + 256 * (text.charCodeAt(i + 1) || 0) + 65536 * (text.charCodeAt(i + 2) || 0) + 16777216 * (text.charCodeAt(i + 3) || 0))
  }
  return numbersDigest(codes)
}
