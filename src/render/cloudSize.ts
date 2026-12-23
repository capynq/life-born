import { hash32 } from '../sim/rng'
import { clamp01 } from './bangFx'
import { BLAST, BLAST_POWER, EASE_OUT, GROWN_S, NEBULA_POWER, SIZE, SIZE_SALT } from './cloudSize.constants'
import { isBlast, type DeathShape } from './deathShape'
import { LIFE } from './linger.constants'
import { lifeOf } from './linger'

const UINT32 = 4294967296

/* A cloud's half span in world units once it is grown, from its star alone: the same at the death, all its life and after a reload, which has the mass in fewer digits. */
export function cloudSize(shape: DeathShape, seed: number, mass: number): number {
  const size = (SIZE.from + (SIZE.span * hash32(seed, SIZE_SALT)) / UINT32) * (lifeOf(seed) >= LIFE.largeFrom ? SIZE.large : 1)
  const push = isBlast(shape) ? BLAST.light + (BLAST.heavy - BLAST.light) * clamp01((Math.fround(mass) - BLAST.fromMass) / BLAST.massSpan) : 1
  return size * push
}

/* The share of its size a cloud has reached at an age, 0 to 1, the same for the lively shell and the settled cloud. */
export function grownShare(shape: DeathShape, age: number): number {
  const out = 1 - Math.pow(1 - clamp01(age / GROWN_S), EASE_OUT)
  return Math.pow(out, isBlast(shape) ? BLAST_POWER : NEBULA_POWER)
}
