import { STAR_GROWTH } from '../config'
import { hash32 } from '../sim/rng'

const ROCKY_SALT = 0x6a09e667

export function isRockyDust(id: number): boolean {
  return hash32(id, ROCKY_SALT) < STAR_GROWTH.rockyShare * 4294967296
}
