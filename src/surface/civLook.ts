import { CIV_HUES } from '../render/civInk'
import { STAGE } from '../systems/civ/config'
import { PATTERN } from '../systems/civ/patterns'

/* How a civilisation looks on its world's globe (LB-9 C6, design 1.2 and 2.3). The page reads the civ's home stage, its cover (the lit share, which already carries famine, plague, war and the fall) and its running pattern from the frame tables, and hands the globe this small value; the paint turns it into marks. */
export const CIV_MODE = { calm: 0, famine: 1, plague: 2, war: 3, uprising: 4, golden: 5, stagnation: 6, boom: 7, broken: 8, dark: 9 } as const
export const CIV_MODES = 10
export const CIV_COVER_STEPS = 20
const COVER_BUCKETS = 12
/* The share of the map that ruins cover on a world whose civ has ended: its peak is not in the frame tables. */
export const RUIN_COVER = 0.4

export interface CivLook {
  /* A home stage of systems/civ/config (settled to inward), or STAGE.ended for ruins. */
  stage: number
  /* The civ's hue on the map (0 to CIV_HUES - 1). */
  hue: number
  /* The lit share of the home world (0 to about 0.55); a colony's is small. */
  cover: number
  mode: number
  /* The civ lives under the ice shell. */
  ice: boolean
  /* A settled world of a civ that lives elsewhere: lights only. */
  colony: boolean
  /* The home ring, 0 to 1 (W5, design 11.3): a ring line round the world and floor(ring x 12) habitats on it; absent or 0 for none. */
  ring?: number
}

/* The ring's steps in the paint key: 0 for none, then one per habitat count (0 to RING_HABITATS). */
export const RING_HABITATS = 12
const RING_STEPS = RING_HABITATS + 2

export function ringStepOf(ring: number | undefined): number {
  return ring === undefined || !(ring > 0) ? 0 : 1 + Math.min(RING_HABITATS, Math.floor(ring * RING_HABITATS))
}

export function coverBucketOf(cover: number): number {
  return Math.max(0, Math.min(COVER_BUCKETS - 1, Math.round(cover * CIV_COVER_STEPS)))
}

/* A small whole number for everything that changes the paint, for the caches that repaint on a change of look (0 for no civ). */
export function civKeyOf(civ: CivLook | undefined): number {
  if (civ === undefined) {
    return 0
  }
  const flags = (civ.ice ? 1 : 0) + (civ.colony ? 2 : 0)
  return 1 + (((civ.stage * CIV_MODES + civ.mode) * CIV_HUES + civ.hue) * COVER_BUCKETS + coverBucketOf(civ.cover)) * 4 + flags + ringStepOf(civ.ring) * LOOK_KEYS
}

const LOOK_KEYS = 8 * CIV_MODES * CIV_HUES * COVER_BUCKETS * 4
export const CIV_KEYS = 1 + LOOK_KEYS * RING_STEPS

/* The home look of a running pattern (design 2.3). `phase` is 0 for the first part of a two-part pattern and 1 for the second (a boom that has broken, a retreat, a shortage, a recovery). */
export function civModeOf(pattern: number, phase: number): number {
  const second = phase >= 1
  switch (pattern) {
    case PATTERN.famine:
      return CIV_MODE.famine
    case PATTERN.plague:
      return CIV_MODE.plague
    case PATTERN.war:
      return CIV_MODE.war
    case PATTERN.uprising:
    case PATTERN.inwardUprising:
    case PATTERN.civilWar:
      return CIV_MODE.uprising
    case PATTERN.homeGolden:
    case PATTERN.golden:
      return CIV_MODE.golden
    case PATTERN.homeStagnation:
    case PATTERN.stagnation:
      return CIV_MODE.stagnation
    case PATTERN.homeBoom:
      return second ? CIV_MODE.broken : CIV_MODE.boom
    case PATTERN.homeDark:
      return CIV_MODE.dark
    case PATTERN.boom:
      return CIV_MODE.boom
    case PATTERN.overreach:
      return second ? CIV_MODE.stagnation : CIV_MODE.boom
    case PATTERN.tradeBoom:
      return second ? CIV_MODE.stagnation : CIV_MODE.calm
    case PATTERN.darkAge:
      return second ? CIV_MODE.stagnation : CIV_MODE.dark
    default:
      return CIV_MODE.calm
  }
}

export function isHomeStage(stage: number): boolean {
  return stage >= STAGE.settled && stage <= STAGE.ended
}
