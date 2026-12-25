import type { StarMarks } from '../../render/rare/markBook'
import { areTouching } from '../../render/touchingShape'
import { isBrownDwarf } from '../../systems/rareStars'
import type { PairDisplay } from '../../systems/pairDisplay'
import type { SunIndex } from '../../systems/pairStars'
import type { PlanetSpec, PlanetState } from '../../systems/types'
import type { RareKind } from '../../ui/rareKinds.constants'
import { keplerYears } from '../../ui/timeScale'
import { listedGiantDisc, listedLoneDisc } from './birthDiscs'
import { DAY_YEARS } from './rare.constants'
import { sharedOrbitName } from './sharedOrbits'
import { coreWorldName, crumblingWorldName, puffWorldName, tailedWorldName } from './wornWorlds'

/* One rare thing: a star (one of a pair with `sun`), a world of it (`planet`), or a body with no star. */
export interface RareBody {
  id: number
  planet: number | null
  sun: SunIndex | null
  /* Where it was when it was seen: near enough to say which is nearest. */
  x: number
  y: number
}

/* A star, or either star of a pair, by the mass it has now. */
export interface StarSeen {
  id: number
  mass: number
  giant: boolean
  paired: boolean
  marks: Readonly<StarMarks> | undefined
}

export interface WorldSeen {
  planet: PlanetSpec
  state: PlanetState
  starMass: number
  /* What the system weighs, by which its drawing and its card know the swarms. */
  hostMass: number
  dead: boolean
  pair: PairDisplay | null
}

/* What a click flies to: the star in its system, the world, the world with its whole orbit in view, or a body that is alone. */
export type RareGoal = 'star' | 'world' | 'orbit' | 'lone'
/* What the tile shows: the body itself, its world, its world under its sun, or on its orbit. */
export type RareView = 'body' | 'world' | 'sunlit' | 'orbit'

interface Entry {
  kind: RareKind
  goal: RareGoal
  view: RareView
  /* Its picture is of one that is none of these as well, so that no two tiles look the same. */
  not?: readonly RareKind[]
  /* Whether one that was listed is so still, asked before a flight to it, for what does not last. */
  still?: (id: number, planet: PlanetSpec | null) => boolean
}

export type StarEntry = Entry & { of: 'star'; is: (star: StarSeen) => boolean }
/* Both stars of a pair at once. */
export type PairEntry = Entry & { of: 'pair'; is: (pair: PairDisplay) => boolean }
/* `once`: a system counts one time, however many of its worlds are so. */
export type WorldEntry = Entry & { of: 'world'; once: boolean; is: (world: WorldSeen) => boolean }
export type LoneEntry = Entry & { of: 'lost' | 'hole'; is: (id: number) => boolean }
export type RareEntry = StarEntry | PairEntry | WorldEntry | LoneEntry

const discStays = (id: number, planet: PlanetSpec | null): boolean => (planet === null ? listedLoneDisc(id) : listedGiantDisc(planet) !== null)

/* Every kind the finder lists, in the order of its tiles: a new kind is one entry here and its words in rareKinds.constants.ts. */
export const RARE_KINDS: readonly RareEntry[] = [
  { kind: 'greatDisc', of: 'world', once: false, goal: 'world', view: 'world', still: discStays, is: (w) => listedGiantDisc(w.planet) === 'great' },
  { kind: 'runaway', of: 'star', goal: 'star', view: 'body', is: (s) => (s.marks?.bow ?? 0) > 0 },
  { kind: 'carbon', of: 'star', goal: 'star', view: 'body', is: (s) => (s.marks?.soot ?? 0) > 0 },
  { kind: 'spun', of: 'star', goal: 'star', view: 'body', is: (s) => (s.marks?.disc ?? 0) > 0 },
  { kind: 'dusted', of: 'star', goal: 'star', view: 'body', is: (s) => (s.marks?.dust ?? 0) > 0 },
  { kind: 'touching', of: 'pair', goal: 'star', view: 'body', is: areTouching },
  { kind: 'brown', of: 'star', goal: 'star', view: 'body', not: ['dwarfDisc'], is: (s) => !s.giant && isBrownDwarf(s.mass) },
  { kind: 'twoSuns', of: 'world', once: true, goal: 'star', view: 'sunlit', not: ['touching'], is: (w) => w.pair !== null && w.pair.stage === 'pair' && w.pair.regime === 'close' },
  { kind: 'deadSun', of: 'world', once: true, goal: 'star', view: 'sunlit', is: (w) => w.dead },
  { kind: 'day', of: 'world', once: false, goal: 'world', view: 'sunlit', is: (w) => keplerYears(w.state.aAU, w.starMass) < DAY_YEARS },
  { kind: 'tailed', of: 'world', once: false, goal: 'world', view: 'world', is: (w) => tailedWorldName(w.planet) !== null },
  { kind: 'crumbling', of: 'world', once: false, goal: 'world', view: 'world', is: (w) => crumblingWorldName(w.planet) !== null },
  { kind: 'puff', of: 'world', once: false, goal: 'world', view: 'world', is: (w) => puffWorldName(w.planet) !== null },
  { kind: 'core', of: 'world', once: false, goal: 'world', view: 'world', is: (w) => coreWorldName(w.planet) !== null },
  { kind: 'trojans', of: 'world', once: false, goal: 'orbit', view: 'orbit', is: (w) => sharedOrbitName(w.planet, w.hostMass) !== null },
  { kind: 'lost', of: 'lost', goal: 'lone', view: 'body', not: ['lostDisc'], is: () => true },
  { kind: 'hole', of: 'hole', goal: 'lone', view: 'body', is: () => true },
  { kind: 'bornDisc', of: 'world', once: false, goal: 'world', view: 'world', still: discStays, is: (w) => listedGiantDisc(w.planet) === 'plain' },
  { kind: 'lostDisc', of: 'lost', goal: 'lone', view: 'body', still: discStays, is: listedLoneDisc },
  { kind: 'dwarfDisc', of: 'star', goal: 'star', view: 'body', still: discStays, is: (s) => !s.paired && isBrownDwarf(s.mass) && listedLoneDisc(s.id) },
]

export function entryOf(kind: RareKind): RareEntry {
  return RARE_KINDS.find((entry) => entry.kind === kind) ?? RARE_KINDS[0]
}
