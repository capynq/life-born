import { snapToRung, yearsPerSecondOf } from '../speedLadder'
import type { FrameData } from '../worker/protocol'

export interface PaceReadout {
  rate: number
  yearsPerSecond: number
  /* The player's stop, and the hold below it (LB-128): its rate in years a second and the civ, or null. */
  pickYearsPerSecond: number
  hold: { yearsPerSecond: number; civ: number | null } | null
  paceScale: number
  /* True while the resume gate keeps the worker at rest. */
  resting: boolean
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
  pace: { readonly rate: number; readonly holding: number | null; readonly holdFor: number | null; readonly resting: boolean }
  speed: { setRate(rate: number): void; readonly effective: number }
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
      const held = source.pace.holding
      const hold = held === null ? null : { yearsPerSecond: yearsPerSecondOf(held), civ: source.pace.holdFor }
      return { rate: source.pace.rate, yearsPerSecond: yearsPerSecondOf(source.pace.rate), pickYearsPerSecond: yearsPerSecondOf(source.speed.effective), hold, paceScale: frame.paceScale, resting: source.pace.resting, worldYear: frame.worldYear, speed: frame.speed, effectiveSpeed: frame.effectiveSpeed, systemTime, spin }
    },
  }
}
