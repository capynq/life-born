import { STAGE, SWARM } from './config'
import { PATTERN } from './patterns'

/* In-system trips of one watched system (LB-133 sysTrips). Row layout, enums and the rules' numbers. Pacing data: nothing here is saved or enters a digest. */

export const TRIP_KIND = { hop: 0, shuttle: 1, builder: 2, ship: 3 } as const
export const TRIP_OUTCOME = { flying: 0, arrived: 1, lost: 2, recalled: 3 } as const
export const TRIP_CARGO = { people: 0, ore: 1, collectors: 2, probe: 3 } as const
/* The place of an end that is no planet slot (a planet slot is 0 or more): none, the swarm's shell, the home ring's habitats (the habitat is the `toSub` column), the system's edge (a ship leaving or arriving). */
export const TRIP_PLACE = { none: -1, shell: -2, ring: -3, edge: -4 } as const

/* One row (doubles): id (a 32-bit hash, stable for the trip's life), civ, kind, fromSlot, fromMoon (a moon index of fromSlot, else -1), toSlot (a planet slot or a TRIP_PLACE), departYear, arriveYear (world years; a recalled, lost or early trip keeps its planned arrival), cargo, outcome, outcomeYear (the year the outcome was fixed, -1 while flying), toSub (a moon index of toSlot, or the habitat index for TRIP_PLACE.ring, else -1). A trip whose departYear is ahead of the world year has not left yet. */
export const TRIP_ROW_NAMES = ['id', 'civ', 'kind', 'fromSlot', 'fromMoon', 'toSlot', 'departYear', 'arriveYear', 'cargo', 'outcome', 'outcomeYear', 'toSub'] as const
export const TRIP_COLUMNS = TRIP_ROW_NAMES.length
export const TRIP_COL = { id: 0, civ: 1, kind: 2, fromSlot: 3, fromMoon: 4, toSlot: 5, departYear: 6, arriveYear: 7, cargo: 8, outcome: 9, outcomeYear: 10, toSub: 11 } as const
/* The table holds at most this many rows: the flying and not yet departed first, then the finished ones that are kept for half a trip's length after they end. Measured at a real seat the table holds about 8 rows (spacefaring, no ring), 64 (starfaring, half a ring), 96 (golden age, full ring) and 145 to 187 at most (an inward people in a golden age, full ring: 12 of the 20 lanes are shuttles of half a day, each holding about 9 rows); past the cap the oldest finished rows go first, then the furthest scheduled, then the latest flying. */
export const TRIP_ROW_CAP = 192

export const TRIPS = {
  /* A hop to a moon and a shuttle to a ring habitat last these many years (days; the drawn moon orbits are not to scale). */
  moonYears: 4 / 365,
  shuttleYears: 0.5 / 365,
  /* Lanes: the seat's moons, the worlds nearest the seat (reach 1 from the space age, reach 2 once starfaring or inward), and the shuttles on a ring (the habitats share them). */
  maxMoons: 3,
  nearWorlds: 2,
  maxWorlds: 6,
  maxShuttles: 6,
  /* Craft in flight at once on each hop and shuttle lane, by stage, before the pattern's multiplier. */
  busyByStage: { [STAGE.spacefaring]: 1, [STAGE.starfaring]: 2, [STAGE.inward]: 3 } as Readonly<Record<number, number>>,
  /* A pattern's multiplier: none in a dark age or a fall, half in a civil war or a stagnation, one and a half in a golden age, a boom or a trade boom. */
  patternMul: {
    [PATTERN.darkAge]: 0,
    [PATTERN.homeDark]: 0,
    [PATTERN.civilWar]: 0.5,
    [PATTERN.stagnation]: 0.5,
    [PATTERN.homeStagnation]: 0.5,
    [PATTERN.golden]: 1.5,
    [PATTERN.homeGolden]: 1.5,
    [PATTERN.boom]: 1.5,
    [PATTERN.homeBoom]: 1.5,
    [PATTERN.tradeBoom]: 1.5,
  } as Readonly<Record<number, number>>,
  /* Builders: a swarm of the whole star's light is this many loads of collectors (a convention), so a builder arrival is 1 / loads of the swarm and the arrivals a year are the real growth a year times loads. At most maxBuilders fly on one lane; builders come from the seat world (else the innermost rocky worlds, at most builderSources) and fly to the shell. */
  swarmLoads: 1e10,
  maxBuilders: 12,
  builderSources: 3,
  /* The shell's orbit when no world sets it: the middle of the habitable zone of a star of luminosity mass^3.5, between 0.95 and 1.4 AU of a sun's. */
  hzMiddleAU: Math.sqrt(0.95 * 1.4),
  /* A hit on an end world within this share of the trip's length of the departure or the arrival loses the trip. */
  lossWindow: 0.25,
  /* The world clock moves in whole years (civ ticks), so the table is made once a year at the least: a trip is made when its departure is before the next year's tick plus ahead. A lane whose trips are shorter than sampleYears (half-day shuttles, days to a moon) sends the trips of a sampleYears-long trip instead: the real length on each row, but a sample of the traffic, still scaled by the stage's and the pattern's busy count. */
  sampleYears: 0.5,
  horizonYears: 1,
  /* A trip is made this share of its own length ahead of its departure (so the page sees it leave), and a finished trip stays this share of its length (at most keepMax years), and for the first frame that shows it. Every lane then holds about (1 + aheadShare + keepShare) x the craft in flight on it. */
  aheadShare: 0.5,
  keepShare: 0.5,
  keepMax: 1000,
  /* The share of hop and moon trips that carry people (the rest ore); shuttles carry people; builders collectors. */
  hopPeople: 0.25,
  moonPeople: 0.1,
  /* One refresh makes at most this many trips on one lane. */
  perLaneBurst: 64,
  swarmHabitats: SWARM.habitats,
} as const
