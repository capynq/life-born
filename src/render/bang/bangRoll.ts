import { hash32 } from '../../sim/rng'
import { LEAN_PAIRS } from './bangRamps.constants'
import { RARE_NAMES, RARE_ODDS, ROLL_RANGE, SWIRL, type RareName } from './bangRoll.constants'

type RangeName = keyof typeof ROLL_RANGE

export interface BangRoll extends Readonly<Record<RangeName, number>> {
  key: number
  /* The heavier side of the front. */
  axis: number
  pair: number
  salts: readonly number[]
  rare: ReadonlySet<RareName>
  swirl: number
}

const UNIT = 1 / 4294967296
const SALTS = 24
const TAU = Math.PI * 2

/* One start's own character, all of it from one 32-bit number. */
export function rollOf(key: number): BangRoll {
  let n = 0
  const next = (): number => hash32(key, 1000 + n++) * UNIT
  const drawn = {} as Record<RangeName, number>
  for (const name of Object.keys(ROLL_RANGE) as RangeName[]) {
    const [lo, hi] = ROLL_RANGE[name]
    drawn[name] = lo + (hi - lo) * next()
  }
  const axis = TAU * next()
  const pair = Math.floor(next() * LEAN_PAIRS.length)
  const rare = new Set<RareName>()
  const luck = next()
  const wanted = luck < RARE_ODDS.two ? 2 : luck < RARE_ODDS.one ? 1 : 0
  while (rare.size < wanted) {
    rare.add(RARE_NAMES[Math.floor(next() * RARE_NAMES.length)])
  }
  const turns = SWIRL.turns[0] + (SWIRL.turns[1] - SWIRL.turns[0]) * next()
  const swirl = rare.has('swirl') ? turns * (next() < 0.5 ? -1 : 1) : 0
  return { ...drawn, key, axis, pair, rare, swirl, salts: Array.from({ length: SALTS }, (_, k) => hash32(key, 5000 + k) * UNIT) }
}

/* The page's draw for a new start. */
export function freshRollKey(): number {
  return Math.floor(Math.random() * 4294967296)
}
