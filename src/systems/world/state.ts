import { civDraw } from '../../engine/civClock'
import { hash32 } from '../../sim/rng'
import { numbersDigest } from '../civ/digest'
import { newCache } from './cache'
import { NO_CITY, NONE, WORLD } from './config'
import { attackerOf } from './side'
import type { City, WorldState } from './types'

const R = WORLD.regions
const SCALE = 1 / 4294967296

/* A fresh world for one civ on one land. Nothing ticks until the script's founding row arrives. */
export function createWorldState(seed: number, civ: number, ice = false): WorldState {
  const s: Omit<WorldState, 'cache'> = {
    seed,
    civ,
    ice: ice ? 1 : 0,
    year: -1,
    warAt: -1,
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
  Object.defineProperty(s, 'cache', { value: newCache(), enumerable: false, writable: false })
  return s as WorldState
}

/* A keyed uniform in (0, 1) for (seed, civ, entity, tick year, salt): it never depends on how ticks were grouped. */
export function draw(s: WorldState, entity: number, year: number, salt: number): number {
  return (civDraw(s.seed, hash32(s.civ, entity), year, salt) + 0.5) * SCALE
}

/* The same draws for many regions at one (year, salt), as a hot loop takes them: regionDraws sets the year and salt, regionDraw(r) equals draw(s, r, year, salt) with the per-region part of civDraw's key read from the world's cache. */
const rd = { keys: new Uint32Array(0) as Uint32Array, low: 0, tail: 0 }

export function regionDraws(s: WorldState, year: number, salt: number): void {
  const c = s.cache
  if (c.drawKeys === null) {
    const keys = new Uint32Array(WORLD.regions)
    for (let r = 0; r < keys.length; r++) {
      keys[r] = hash32(s.seed, hash32(s.civ, r))
    }
    c.drawKeys = keys
  }
  rd.keys = c.drawKeys
  rd.low = year % 4294967296
  rd.tail = hash32(Math.floor(year / 4294967296), salt)
}

export function regionDraw(r: number): number {
  return (hash32(hash32(rd.keys[r], rd.low), rd.tail) + 0.5) * SCALE
}

/* A city by id, through an index kept in the world's cache: rebuilt when the city array is replaced (trimmed), extended when cities are appended. Ids are unique, so a stale slot never matches. */
export function cityById(s: WorldState, id: number): City | undefined {
  const list = s.cities
  const c = s.cache
  if (c.cityList !== list || c.cityLen > list.length) {
    c.cityList = list
    c.cityLen = 0
  }
  if (c.cityLen < list.length) {
    if (c.cityIdx.length < s.nextCity) {
      const grown = new Int32Array(Math.max(s.nextCity, 2 * c.cityIdx.length))
      grown.set(c.cityIdx)
      c.cityIdx = grown
    }
    for (let i = c.cityLen; i < list.length; i++) {
      c.cityIdx[list[i].id] = i
    }
    c.cityLen = list.length
  }
  if (id < 0 || id >= c.cityIdx.length) {
    return undefined
  }
  const city = list[c.cityIdx[id]]
  return city !== undefined && city.id === id ? city : undefined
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

/* The import fills a fresh world, so an imported world has the same shape as a created one and a fresh cache. */
export function importWorld(data: WorldExport): WorldState {
  const copy = JSON.parse(JSON.stringify(data)) as Record<string, unknown>
  const s = createWorldState(0, 0)
  const out = s as unknown as Record<string, unknown>
  const makers = TYPED.map((key) => s[key].constructor as Uint8ArrayConstructor)
  for (const key of Object.keys(copy)) {
    out[key] = copy[key]
  }
  TYPED.forEach((key, i) => (out[key] = new makers[i](copy[key] as number[])))
  if (copy.warAt === undefined) {
    s.warAt = s.year
  }
  for (const w of s.wars) {
    w.fought ??= -1
    w.attacker ??= attackerOf(s, w.a, w.b, w.kind)
  }
  return s
}

export function worldDigest(s: WorldState): string {
  const text = JSON.stringify(exportWorld(s))
  const codes: number[] = []
  for (let i = 0; i < text.length; i += 4) {
    codes.push(text.charCodeAt(i) + 256 * (text.charCodeAt(i + 1) || 0) + 65536 * (text.charCodeAt(i + 2) || 0) + 16777216 * (text.charCodeAt(i + 3) || 0))
  }
  return numbersDigest(codes)
}
