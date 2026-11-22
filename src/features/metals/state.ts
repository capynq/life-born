import type { Region } from '../../engine/region'

export const METALS_ID = 'metals'

/* Yields of the LB-63 design (docs/design/2026-11-22-emergent-metals.md), as the owner set them on 2026-11-22. physPerGame maps game mass to the physical mass the yields assume, anchored on the supernova threshold (35 game mass is 8 solar masses). prompt is metal per unit birth mass from the stars above 9 solar masses that a game birth stands for. iaYield is the share of a Type Ia dwarf burnt to metal, which offsets the game's high Type Ia rate. ejectaShare is the share of a fresh yield handed to the older gas around the ejecta. */
export const METALS = {
  solar: 0.0134,
  physPerGame: 8 / 35,
  agb: 0.008,
  ccBase: 0.04,
  ccSlope: 0.01,
  ccMax: 0.15,
  prompt: 0.016,
  iaYield: 0.35,
  ejectaShare: 0.5,
  depositCount: 6,
  depositReach: 60,
  mixHz: 1,
  mixRadius: 20,
  mixTime: 60,
}

export type MetalChannel = 'prompt' | 'cc' | 'agb' | 'ia'

/* Metal mass held outside the bodies, each entry beside the mass ledger it rides with: the cosmic pool, every halo's hot (owed) and cooled (due) gas, every hole's quasar hot halo, metal that left the box (escaped) and the residue of clamped takes (lost). made counts the metal each channel created. */
export interface MetalLedger {
  pool: number
  owed: Record<number, number>
  due: Record<number, number>
  hot: Record<number, number>
  escaped: number
  lost: number
  made: Record<MetalChannel, number>
  /* Sim time from which star metals are known. Absent for a universe traced from the start; a tolerant restore of a save made before the tracer stamps its restore time, since the stars it brought read metal 0 without being pristine. */
  since?: number
}

export function metalsOn(region: Region): boolean {
  return Object.hasOwn(region.featureState, METALS_ID)
}

export function metalLedger(region: Region): MetalLedger {
  return region.state<MetalLedger>(METALS_ID, () => ({ pool: 0, owed: {}, due: {}, hot: {}, escaped: 0, lost: 0, made: { prompt: 0, cc: 0, agb: 0, ia: 0 } }))
}

export function markMetalsSince(region: Region): void {
  if (metalsOn(region)) {
    metalLedger(region).since = region.time
  }
}

/* Z/Z☉ of a body for the page, or -1 when it is not known: the tracer is off, or the body is a star born before the tracer reached its save. */
export function relZ(region: Region, index: number, ledger: MetalLedger | null, stellar: boolean): number {
  if (ledger === null) {
    return -1
  }
  const { bodies } = region
  if (stellar && ledger.since !== undefined && region.time - bodies.age[index] < ledger.since) {
    return -1
  }
  return bodies.mass[index] > 0 ? bodies.metal[index] / bodies.mass[index] / METALS.solar : 0
}

/* Z/Z☉ a star is born with, for the starBorn event: -1 when the tracer is off. */
export function birthZ(region: Region, index: number): number {
  if (!metalsOn(region)) {
    return -1
  }
  const { bodies } = region
  return bodies.mass[index] > 0 ? bodies.metal[index] / bodies.mass[index] / METALS.solar : 0
}

export function madeTotal(ledger: MetalLedger): number {
  return ledger.made.prompt + ledger.made.cc + ledger.made.agb + ledger.made.ia
}

export function ratio(metal: number | undefined, mass: number): number {
  return metal !== undefined && mass > 0 ? metal / mass : 0
}
