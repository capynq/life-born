import { hash32 } from '../sim/rng'

export function planetSeed(starSeed: number, index: number): number {
  return hash32(starSeed, index)
}

export function unitFrom(seed: number, salt: number): number {
  return hash32(seed, salt) / 4294967296
}
