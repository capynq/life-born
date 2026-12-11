import { hash32 } from '../sim/rng'
import { BIN_CAP, impactsInBin, scratchImpacts, type HazardRow, type ImpactTier } from './bombardment'

/* LB-129: what an impactor looks like and where it comes from, drawn from the hit's own hash under salts no other draw uses. The schedule's draws (slot, tier, water, bare) and their order are untouched; these three are extra reads of the same hj. */
const SALT_APPROACH = 0x63706170
const SALT_SIZE = 0x6370737a
const SALT_SHAPE = 0x63707368
const UINT32_SCALE = 1 / 4294967296
const SIZE_KM: Readonly<Record<ImpactTier, readonly [number, number]>> = { 3: [100, 500], 4: [500, 2000] }

/* One scheduled hit as the page may draw it: `key` is the hit's hash (stable for the bin and the draw index, unique per system in practice), `approach` a unit in [0, 1) the path model reads for its side and perihelion, `sizeKm` the diameter inside the tier's class, `shape` a 32-bit seed for the nucleus. */
export interface Impactor {
  key: number
  bin: number
  slot: number
  tier: ImpactTier
  shower: boolean
  approach: number
  sizeKm: number
  shape: number
}

export function scratchImpactors(): Impactor[] {
  return Array.from({ length: 2 * BIN_CAP }, () => ({ key: 0, bin: 0, slot: 0, tier: 3 as ImpactTier, shower: false, approach: 0, sizeKm: 0, shape: 0 }))
}

const own = scratchImpacts()

export function approachOf(hj: number): number {
  return hash32(hj, SALT_APPROACH) * UINT32_SCALE
}

export function sizeKmOf(tier: ImpactTier, hj: number): number {
  const [low, high] = SIZE_KM[tier]
  return low + (high - low) * hash32(hj, SALT_SIZE) * UINT32_SCALE
}

export function shapeOf(hj: number): number {
  return hash32(hj, SALT_SHAPE)
}

/* The hits of one bin as impactors, in the order impactsInBin gives them (base stream, then the shower's), without the folds' own scratch: it fills `out` and gives the count. A hit's hash is the one impactsInBin drew it from: hash32(hash32(row.key, bin), j) for the base stream and j + BIN_CAP for the shower's. Slots here are planet indices; whether the fold drops or turns a hit away is the caller's reading of the record. */
export function impactorsOfBin(row: HazardRow, bin: number, bornAt: number, shower: boolean, out: Impactor[]): number {
  const n = impactsInBin(row, bin, bornAt, shower, own)
  const h = hash32(row.key, bin)
  let base = 0
  while (base < n && !own[base].shower) {
    base++
  }
  for (let k = 0; k < n; k++) {
    const hit = own[k]
    const hj = hash32(h, hit.shower ? k - base + BIN_CAP : k)
    const into = out[k]
    into.key = hj
    into.bin = bin
    into.slot = hit.slot
    into.tier = hit.tier
    into.shower = hit.shower
    into.approach = approachOf(hj)
    into.sizeKm = sizeKmOf(hit.tier, hj)
    into.shape = shapeOf(hj)
  }
  return n
}
