import type { SlotMode } from '../../src/systems/habitability'

/* What the recorder keeps of one headless universe. Times on spells, hits and born are region.time (the clock the sim's life tick will keep); `offset` is region.time minus epochTime, and the horizons and the big-galaxy rule are on epochTime. */
export interface Spell {
  sysId: number
  slot: number
  mode: SlotMode
  start: number
  end: number
  key: number
  locked: boolean
}

/* lifeTier is the sim's own reading of the hit for life, or LIFE_TIER_AT_LANDING (salted hits) to read it from the slot's mode when the hit lands. */
export const LIFE_TIER_AT_LANDING = -1

export interface Hit {
  sysId: number
  slot: number
  bin: number
  tier: 3 | 4
  lifeTier: number
  shower: boolean
}

export interface GalaxyMark {
  records: { key: number; stars: number; bigAt: number }[]
  successor: Record<string, number>
}

export interface Recorded {
  seed: number
  offset: number
  duration: number
  every: number
  spells: Spell[]
  hits: Hit[]
  born: Record<string, number>
  marks: Record<string, GalaxyMark>
  ledgerImpacts: number
  ledgerShowers: number
  showerBins: Record<string, number[]>
}

export interface Arrival {
  time: number
  mode: SlotMode
  key: number
  chain: number
}

export interface SlotOutcome {
  sysId: number
  slot: number
  firstLife: number
  minds: Arrival[]
  stalledRung: number
  closedStalled: boolean
  lastMode: SlotMode
  everLife: boolean
  everSurfaceLife: boolean
}
