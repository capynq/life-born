import { snapToRung, yearsPerSecondOf } from '../speedLadder'
import type { FrameData } from '../worker/protocol'

export interface PaceReadout {
  rate: number
  yearsPerSecond: number
  paceScale: number
  worldYear: number
  speed: number
  effectiveSpeed: number
  systemTime: number
  spin: number
}

export interface PaceHooks {
  setYears(yearsPerSecond: number): number
  paceInfo(): PaceReadout | null
}

export interface PaceSource {
  pace: { readonly rate: number }
  speed: { setRate(rate: number): void }
  syncSpeed(): void
  latest(): FrameData | null
  visual(): { systemTime: number; spin: number }
}

/* Dev only: `setYears` picks the stop nearest to a rate in years per second, and `paceInfo` reads the commanded rate, the world clock and the visual clock the page draws with. */
export function paceHooksOf(source: PaceSource): PaceHooks {
  return {
    setYears: (years) => {
      const rate = snapToRung(years / yearsPerSecondOf(1))
      source.speed.setRate(rate)
      source.syncSpeed()
      return yearsPerSecondOf(rate)
    },
    paceInfo: () => {
      const frame = source.latest()
      if (frame === null) {
        return null
      }
      const { systemTime, spin } = source.visual()
      return { rate: source.pace.rate, yearsPerSecond: yearsPerSecondOf(source.pace.rate), paceScale: frame.paceScale, worldYear: frame.worldYear, speed: frame.speed, effectiveSpeed: frame.effectiveSpeed, systemTime, spin }
    },
  }
}
