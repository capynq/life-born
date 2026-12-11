import type { PlanetClass } from '../../systems/types'
import { COL, ROW_KIND, ROW_LENGTH } from '../../systems/world/script'
import type { LandKey } from './types'

/* The classes a land row can name, by index (the same list the frame's class column uses). */
export const LAND_CLASSES = ['lava', 'desert', 'ocean', 'temperate', 'frozen', 'super-earth', 'gas-giant', 'ice-giant', 'barren', 'greenhouse', 'sub-neptune', 'hot-jupiter', 'icy-ocean'] as const satisfies readonly PlanetClass[]

const CLASS_STRIDE = 100000

export const isLandRow = (row: readonly number[]): boolean => row[COL.kind] === ROW_KIND.land

/* A land row (design 3.1): the new key's class and temperature bucket in `a`, its wet, bare and under bits in `b`, every civ column zero. The system, slot and planet seed never change, so the row leaves them out. */
export function landRowOf(year: number, key: LandKey): number[] {
  const row = new Array<number>(ROW_LENGTH).fill(0)
  row[COL.year] = year
  row[COL.kind] = ROW_KIND.land
  row[COL.a] = LAND_CLASSES.indexOf(key.cls as (typeof LAND_CLASSES)[number]) * CLASS_STRIDE + key.tempK
  row[COL.b] = key.wet + 2 * key.bare + 4 * key.under
  return row
}

/* The key a land row names, on the planet of `base`. */
export function keyOfRow(base: LandKey, row: readonly number[]): LandKey {
  const a = row[COL.a]
  const b = row[COL.b]
  const cls = Math.floor(a / CLASS_STRIDE)
  return { sysId: base.sysId, slot: base.slot, seed: base.seed, cls: LAND_CLASSES[cls], wet: b & 1, bare: (b >> 1) & 1, tempK: a - cls * CLASS_STRIDE, under: (b >> 2) & 1 }
}
