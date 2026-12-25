import { M } from '../mats.constants'
import { CAUSE } from '../types'

/* What an end leaves of a town at first: the part of its height that stands, and what lies on its broken tops and floors. */
export interface End {
  stands: number
  dust: readonly number[]
  /* The part of its walls that is black with fire. */
  burnt: number
}

const STONES = [M.rubble, M.stoneDark, M.rubble, M.mud] as const
const PLAIN: End = { stands: 0.62, dust: STONES, burnt: 0 }

export const ENDS: Readonly<Record<number, End>> = {
  [CAUSE.faded]: PLAIN,
  [CAUSE.war]: { stands: 0.42, dust: [M.rubble, M.char, M.ash, M.stoneDark], burnt: 0.4 },
  [CAUSE.ended]: { stands: 1.25, dust: STONES, burnt: 0 },
  [CAUSE.starved]: { ...PLAIN, stands: 0.9 },
  [CAUSE.fall]: { stands: 0.55, dust: [M.rubble, M.stoneDark, M.ash, M.rubble], burnt: 0.12 },
  [CAUSE.plague]: { ...PLAIN, stands: 1.15 },
  [CAUSE.impact]: { stands: 0.2, dust: [M.ash, M.ash, M.rubble, M.char], burnt: 0.5 },
  [CAUSE.drowned]: { stands: 0.6, dust: [M.wetSand, M.mud, M.moss, M.stoneDark], burnt: 0 },
  [CAUSE.iced]: { stands: 0.85, dust: [M.snow, M.snow, M.snowDark, M.snow], burnt: 0 },
  [CAUSE.dried]: { stands: 0.7, dust: [M.sand, M.sand, M.sandDark, M.sand], burnt: 0 },
}
export const PLAIN_END = PLAIN

/* Land that lets nothing grow over a dead town: its dust spreads there in place of the green. */
export const BARREN: ReadonlySet<number> = new Set([CAUSE.iced, CAUSE.dried])

/* How long the walls of each age last, in years (design 5.2), and the steps in which the green is seen to grow over them. */
export const RUIN_LIFE = [5e4, 5e4, 5e6, 5e6, 5e7, 5e7, 5e8, 5e8] as const
export const GREEN_STEPS = 8
export const GREEN_LEAST = 0.12

/* The part of its height a wall has lost when the green has all of it. */
export const WORN = 0.72
/* Past this height a broken house keeps its floors and loses its top. */
export const HIGH = 12
export const GREENS = [M.grassA, M.moss, M.grassB, M.leafA] as const
export const IVY = [M.leafC, M.moss, M.leafA] as const
