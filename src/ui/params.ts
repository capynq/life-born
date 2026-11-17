import { MAX_SPEED } from './speed'

export interface Params {
  seed: number
  autobang: boolean
  speed: number
  lab: string | null
}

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

  return { seed, autobang, speed, lab: query.get('lab') }
}
