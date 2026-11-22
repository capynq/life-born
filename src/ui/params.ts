import { VOID_CONTRAST_DEFAULT, WORLD_SCALE_DEFAULT } from '../config'
import type { Fate } from '../features/fate'
import type { GalaxyModel, MetalsMode, PlanetsMode } from '../save/format'
import type { WorldParams } from '../worker/protocol'
import { MAX_SPEED } from './speed'

export interface Params {
  seed: number
  autobang: boolean
  speed: number
  lab: string | null
  debug?: boolean
}

export const WORLD_SCALE_RANGE = { min: 1, max: 2, fallback: WORLD_SCALE_DEFAULT } as const
export const VOID_CONTRAST_RANGE = { min: 0, max: 0.2, fallback: VOID_CONTRAST_DEFAULT } as const

const MAX_SEED = 4294967295
const MIN_SPEED = 0
const DEFAULT_SPEED = 1

export function parseParams(search: string, randomSeed: () => number): Params {
  const query = new URLSearchParams(search)

  const rawSeed = query.get('seed')
  const seed = rawSeed !== null && /^\d+$/.test(rawSeed) && Number(rawSeed) <= MAX_SEED ? Number(rawSeed) : randomSeed()

  const rawAutobang = query.get('autobang')
  const autobang = rawAutobang !== null && rawAutobang !== '0' && rawAutobang !== 'false'

  const rawSpeed = query.get('speed')
  const parsedSpeed = rawSpeed === null || rawSpeed.trim() === '' ? Number.NaN : Number(rawSpeed)
  const speed = Number.isFinite(parsedSpeed)
    ? Math.min(MAX_SPEED, Math.max(MIN_SPEED, parsedSpeed))
    : DEFAULT_SPEED

  const rawDebug = query.get('debug')
  const debug = rawDebug !== null && rawDebug !== '0' && rawDebug !== 'false'

  return { seed, autobang, speed, lab: query.get('lab'), debug }
}

export function directorParam(search: string): boolean {
  const raw = new URLSearchParams(search).get('director')
  return raw !== '0' && raw !== 'false'
}

export function withSeed(search: string, seed: number): string {
  const query = new URLSearchParams(search)
  query.set('seed', String(seed))
  return `?${query.toString()}`
}

export function syncSeedUrl(seed: number): void {
  try {
    history.replaceState(history.state, '', `${location.pathname}${withSeed(location.search, seed)}${location.hash}`)
  } catch {
    return
  }
}

function parseCount(search: string, key: string): number | undefined {
  const raw = new URLSearchParams(search).get(key)
  if (raw === null || raw.trim() === '') {
    return undefined
  }
  const value = Number(raw)
  if (!Number.isFinite(value)) {
    return undefined
  }
  return Math.max(0, Math.floor(value))
}

export function parseThreads(search: string, cap: number): number | undefined {
  const value = parseCount(search, 'threads')
  return value === undefined ? undefined : Math.min(cap, value)
}

export function parseSpin(search: string): number | undefined {
  return parseCount(search, 'spin')
}

export function parseBinaries(search: string): boolean | undefined {
  const raw = new URLSearchParams(search).get('binaries')
  if (raw === null || raw.trim() === '') {
    return undefined
  }
  return raw !== '0' && raw !== 'false'
}

export function parseBirthMass(search: string): boolean | undefined {
  const raw = new URLSearchParams(search).get('birthmass')
  if (raw === null || raw.trim() === '') {
    return undefined
  }
  return raw !== '0' && raw !== 'false'
}

export function parseHalos(search: string): boolean | undefined {
  const raw = new URLSearchParams(search).get('halos')
  if (raw === null || raw.trim() === '') {
    return undefined
  }
  return raw !== '0' && raw !== 'false'
}

export function parseEnvelope(search: string): boolean | undefined {
  const raw = new URLSearchParams(search).get('envelope')
  if (raw === null || raw.trim() === '') {
    return undefined
  }
  return raw !== '0' && raw !== 'false'
}

export function parseQuasar(search: string): boolean | undefined {
  const raw = new URLSearchParams(search).get('quasar')
  if (raw === null || raw.trim() === '') {
    return undefined
  }
  return raw !== '0' && raw !== 'false'
}

export function parseGalaxy(search: string): GalaxyModel | undefined {
  const raw = new URLSearchParams(search).get('galaxy')
  return raw === 'a' || raw === 'classic' ? raw : undefined
}

export function parsePlanets(search: string): PlanetsMode | undefined {
  const raw = new URLSearchParams(search).get('planets')
  return raw === 'ready' || raw === 'forming' ? raw : undefined
}

export function parseMetals(search: string): MetalsMode | undefined {
  const raw = new URLSearchParams(search).get('metals')
  if (raw === 'off' || raw === '0' || raw === 'false') {
    return 'off'
  }
  if (raw === 'planets') {
    return 'planets'
  }
  return raw === 'trace' || raw === '1' || raw === 'true' ? 'trace' : undefined
}

export function parseCosmos(search: string): boolean | undefined {
  const raw = new URLSearchParams(search).get('cosmos')
  if (raw === null || raw.trim() === '') {
    return undefined
  }
  return raw !== '0' && raw !== 'false'
}

export function parseFate(search: string): Fate | undefined {
  const raw = new URLSearchParams(search).get('fate')
  return raw === 'lambda' || raw === 'freeze' || raw === 'crunch' || raw === 'rip' ? raw : undefined
}

export function parseSmbh(search: string): boolean | undefined {
  const raw = new URLSearchParams(search).get('smbh')
  if (raw === null || raw.trim() === '') {
    return undefined
  }
  return raw !== '0' && raw !== 'false'
}

export function parseBhRule(search: string): 'vent' | 'decline' | undefined {
  const raw = new URLSearchParams(search).get('bhrule')
  return raw === 'vent' || raw === 'decline' ? raw : undefined
}

export function parseWorldParams(search: string): WorldParams {
  const query = new URLSearchParams(search)
  return {
    scale: boundedNumber(query.get('world'), WORLD_SCALE_RANGE),
    voidContrast: boundedNumber(query.get('voids'), VOID_CONTRAST_RANGE),
  }
}

function boundedNumber(raw: string | null, range: { min: number; max: number; fallback: number }): number {
  if (raw === null || raw.trim() === '') {
    return range.fallback
  }
  const value = Number(raw)
  if (!Number.isFinite(value)) {
    return range.fallback
  }
  return Math.min(range.max, Math.max(range.min, value))
}
