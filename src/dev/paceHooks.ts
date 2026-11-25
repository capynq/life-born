import type { Rung } from '../worker/pace'
import type { FrameData } from '../worker/protocol'

export interface PaceReadout {
  rung: Rung
  paceScale: number
  worldYear: number
  speed: number
  effectiveSpeed: number
  systemTime: number
  spin: number
}

export interface PaceHooks {
  setRung(rung: Rung | null): Rung
  paceInfo(): PaceReadout | null
}

export interface PaceSource {
  pace: { force(rung: Rung | null): void; readonly current: Rung }
  latest(): FrameData | null
  visual(): { systemTime: number; spin: number }
}

/* Dev only: `setRung` forces a pace rung (null hands it back to the focus), and `paceInfo` reads the pace, the world clock and the visual clock the page draws with. */
export function paceHooksOf(source: PaceSource): PaceHooks {
  return {
    setRung: (rung) => {
      source.pace.force(rung)
      return rung ?? source.pace.current
    },
    paceInfo: () => {
      const frame = source.latest()
      if (frame === null) {
        return null
      }
      const { systemTime, spin } = source.visual()
      return { rung: source.pace.current, paceScale: frame.paceScale, worldYear: frame.worldYear, speed: frame.speed, effectiveSpeed: frame.effectiveSpeed, systemTime, spin }
    },
  }
}
