import { defineFeature } from '../engine/feature'
import type { Regime } from '../systems/binary'

export type PairBreakCause = 'supernova' | 'typeIa'

export interface TidalFields {
  tidal: boolean
  angle: number
}

declare module '../engine/events' {
  interface EventMap {
    nova: { id: number; sysId: number; x: number; y: number; count: number; core: number }
    typeIa: { id: number; x: number; y: number; core: number }
    pairBroken: { id: number; x: number; y: number; cause: PairBreakCause; regime: Regime }
  }
}

export const binariesFeature = defineFeature({ id: 'binaries' })
