import type { Screen } from '../../base/screen'
import type { JumpLook, JumpMoment, JumpStage } from './jumpLook'
import { STILL_LIGHT } from './still.constants'

const nothing = (): void => undefined
const STAGE: JumpStage<JumpMoment> = { her: nothing, under: nothing, over: nothing }

function glow(s: Screen, { x, y }: JumpMoment, share: number): void {
  s.glow(x, y, STILL_LIGHT.wide * (0.5 + 1.1 * share), STILL_LIGHT.ink, 0.55 * share, 6)
}

/* For calm eyes: light gathers in her as one quiet glow and goes out of her again. Nothing moves, nothing flashes. */
export const still: JumpLook = {
  leaving: { ...STAGE, under: (s, m) => glow(s, m, m.share) },
  underWay: { ...STAGE, under: (s, m) => glow(s, m, 1 - Math.min(1, m.t / STILL_LIGHT.fadesS)) },
  arriving: STAGE,
}
