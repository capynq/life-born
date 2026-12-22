/* The world model's starting numbers (world-sim design 9.1; all to be tuned in the lab). Times are world years. Population is in units of about a million people. */
export const WORLD = {
  regions: 192,
  habitableFloor: 3,
  countriesAlive: 16,
  countryIds: 255,
  citiesAlive: 160,
  ruinsKept: 64,
  /* Years a ruin of an ended world is shown after it fell (a starting value, realistic: about a million years); see ruins.ts. */
  ruinFadeYears: 1e6,
  logRows: 96,
  warsAlive: 4,
  /* While a war is on, its front moves at least this often, in years, whatever the stage's grid is (tick.ts). */
  warStep: 2,
  /* The tick grid by stage (design 2.2): base tick and the cap on ticks per stage entry (tick = max(base, need / cap)). */
  tick: { rising: 250e3, settled: 50, worldwide: 2, spacefaring: 10, spacefaringIce: 50, starfaring: 25e6, inward: 5e6 },
  tickCap: { rising: 40, settled: 300, worldwide: 200, spacefaring: 300 },
  /* A stage entry that runs past twice its cap doubles its tick from there (stagnation and the Fall stretch a stage). */
  stretchCap: 2,
  /* The civ's great war and uprising patterns: one-year event ticks, at most this many per pattern. */
  eventCap: 60,
  /* Population relaxes toward its target with this e-fold, in ticks of the running stage. */
  relaxTicks: 1.6,
  /* In event mode (an event grid running) population moves at least this share of the way each tick (design 4.2). */
  eventRelax: 0.2,
  /* Target population: popPerArea x habitable area x era capacity x the civ's cover; in RISING the bands hold risingPop x area x (0.1 + 0.9 progress). */
  popPerArea: 4,
  risingPop: 0.0004,
  eraCap: [0.05, 0.05, 0.15, 0.3, 1, 2, 4, 6],
  urban: [0.02, 0.05, 0.1, 0.15, 0.5, 0.7, 0.85, 0.9],
  /* RISING: bands roam to a neighbour region with this e-fold per hop. SETTLED: farming starts in 1 to cradlesMax cradles and spreads a hop per farmHop years. */
  roamYears: 400e3,
  cradlesMax: 3,
  farmHop: 320,
  /* Unfarmed land the bands still roam keeps this share of a farmed region's weight; unowned farmland this share of owned. */
  roamWeight: 0.02,
  unownedAccess: 0.5,
  /* Reach in region hops from a capital, and sea links by water cells, per era E0 to E7 (99 is unlimited). */
  reach: [1, 2, 4, 4, 8, 99, 99, 99],
  seaReach: [2, 3, 8, 8, 99, 99, 99, 99],
  /* A country claims an unowned farmed neighbour within its reach with this e-fold, per era. */
  claimYears: [400, 260, 160, 120, 30, 20, 1e9, 1e9],
  /* A city founds when its region's population reaches cityFound x the farmed mean density x its area, and at least cityMin. It dies after cityLowTicks ticks below cityDie x that, or at devastation cityRuin. */
  cityFound: 0.7,
  cityMin: 0.05,
  cityDie: 0.3,
  cityLowTicks: 3,
  cityRuin: 0.8,
  /* Border wars (design 4.4): per-year rate by era E0 to E7, times (0.5 + T) and the summed aggression of the pair (mean 1); lengths by era. */
  warRate: [0, 1 / 250, 1 / 120, 1 / 80, 1 / 60, 1 / 300, 0, 0],
  warYears: [
    [0, 0],
    [30, 160],
    [20, 100],
    [10, 60],
    [5, 40],
    [5, 30],
    [0, 0],
    [0, 0],
  ] as readonly (readonly [number, number])[],
  /* Each war pushes flipPace times a year of fighting (by era), on the front regions with the most pressure (advantage^2 / defence x a keyed draw); a push takes its region with chance 4 flip x advantage^2 (a fortress halves it). A taken region gains devastation and keeps popHit of its people. */
  flipPace: [0, 0.04, 0.05, 0.08, 0.15, 0.15, 0, 0],
  flip: 0.15,
  devastHit: 0.3,
  devastFold: 30,
  popHit: 0.85,
  /* The chance by era that a taken region's city is razed to a ruin (old wars sacked towns; modern ones mostly occupy). */
  sack: [0, 0.3, 0.2, 0.12, 0.06, 0.03, 0, 0],
  /* Purposes re-pick at an era change only when the new one beats the old by this factor. */
  purposeHysteresis: 1.5,
  /* Region draws: the share of rare and sacred regions. */
  rare: 0.1,
  sacred: 0.05,
  palette: 14,
  /* Event ticks per civ pattern (design 2.2): war and uprising one year, capped at eventCap; plague and famine two years, capped at blightCap. */
  blightTick: 2,
  blightCap: 30,
  /* Unions (design 4.3): 0.6 per century x K x the excess over N*, the pair weighted by openness; near-equals (within unionEqual) from the industrial age form a named union. World government: space age on, K at least worldK, worldMax countries or fewer, once a century. A union breaks up at breakupRate per century x (1 - K) x (T + 0.2): its most restless member leaves under its old name. */
  unionRate: 0.6 / 100,
  unionEqual: 1.5,
  worldRate: 1 / 100,
  worldK: 0.7,
  worldMax: 3,
  breakupRate: 0.3 / 100,
  /* A country younger than this does not join a union: it has just won its freedom. */
  unionGrace: 150,
  /* Plague (design 4.8): starts at the largest port, hops one route a blight tick with chance plagueHop, keeps a region sick sickYears, and on arrival kills 10 to 25% of its people (city size x0.75 to 0.9) until the civ's cover hit is met; a sick town under plagueTown people dies with chance plagueDeath. A struck region keeps a weight cut that heals with an e-fold of scarYears. */
  plagueHop: 0.5,
  sickYears: 6,
  plagueKill: [0.1, 0.25] as readonly [number, number],
  plagueTown: 0.15,
  plagueDeath: 0.5,
  scarYears: 25,
  /* Famine (design 4.8): farm regions drier than the world median plus 15 to 30% of the rest are at risk; it starts in the driest one to three and spreads to bordering regions at risk with chance famineHop a blight tick; struck fields lose famineLoss of their people a tick until the civ's cover hit is met, then recover. */
  famineHop: 0.6,
  famineExtra: [0.15, 0.3] as readonly [number, number],
  famineLoss: 0.15,
  famineSeeds: 3,
  /* The weight a struck region keeps while it is sick or starving. */
  harm: 0.5,
  /* The Fall (design 4.8): 60 to 80% of the cities become ruins of their era, every country ends and the borders dissolve; surviving towns beyond every capital's reach rise as small countries with an e-fold of riseYears by era (recovery). Boom then collapse: the largest country shatters along culture lines into 2 to 5 parts, and 20 to 40% of its cities lose half their people. */
  fallRuin: [0.6, 0.8] as readonly [number, number],
  /* After the Fall the world stays dark this many years: no town is founded, no land is claimed, no country rises; then recovery begins. */
  darkYears: 300,
  riseYears: [1e9, 300, 400, 600, 1e9, 1e9, 1e9, 1e9],
  collapseParts: [2, 5] as readonly [number, number],
  collapseHit: [0.2, 0.4] as readonly [number, number],
  /* Snapshots for looking back (design 7): one at each era change, the Fall and the end (eraSnaps kept, the oldest dropped first), and keyframes every snapEvery ticks (keySnaps kept: when full every other one goes and the spacing doubles). */
  eraSnaps: 8,
  keySnaps: 8,
  snapEvery: 32,
} as const

export const ERA = { camps: 0, villages: 1, kingdoms: 2, earlyModern: 3, industrial: 4, space: 5, interstellar: 6, mega: 7 } as const

export const MODE = { surface: 0, shelf: 1, under: 2 } as const

export const PURPOSE = { capital: 0, farming: 1, port: 2, mining: 3, holy: 4, fortress: 5, industry: 6, science: 7, spaceport: 8 } as const
export const PURPOSE_COUNT = 9

export const RUIN = { none: 0, faded: 1, war: 2, ended: 3, starved: 4, fall: 5, plague: 6, drowned: 7, iced: 8, dried: 9 } as const

/* A country's form: plain, a named union of near-equals, or the world government. */
export const FORM = { plain: 0, union: 1, world: 2 } as const

export const BLIGHT = { plague: 0, famine: 1 } as const

export const SNAP = { era: 0, key: 1, fall: 2, end: 3, land: 4 } as const

export const WAR_KIND = { border: 0, great: 1, civil: 2 } as const

export const LOG = {
  founded: 0,
  warBegun: 1,
  warEnded: 2,
  conquest: 3,
  cityTaken: 4,
  firstCity: 5,
  capitalMoved: 6,
  stage: 7,
  ended: 8,
  farming: 9,
  greatWar: 10,
  civilWar: 11,
  countryFell: 12,
  razed: 13,
  union: 14,
  unionFormed: 15,
  breakup: 16,
  worldGov: 17,
  plague: 18,
  plagueEnded: 19,
  famine: 20,
  famineEnded: 21,
  fall: 22,
  collapse: 23,
  rise: 24,
  uprising: 25,
  landChanged: 26,
} as const

export const NONE = 255
export const NO_CITY = 65535

export const SALT = {
  cradle: 0x77637264,
  cradles: 0x7763726e,
  roam: 0x7772616d,
  farm: 0x77666172,
  claim: 0x77636c6d,
  traits: 0x77747274,
  war: 0x77776172,
  warPick: 0x7777706b,
  warLen: 0x77776c6e,
  flip: 0x77666c70,
  rare: 0x77726172,
  sacred: 0x77736163,
  vein: 0x7776656e,
  site: 0x77736974,
  colour: 0x77636f6c,
  partition: 0x77707274,
  warp: 0x77777270,
  city: 0x77637479,
  great: 0x77677274,
  breakaway: 0x7762726b,
  sack: 0x7773636b,
  union: 0x77756e69,
  unionPick: 0x7775706b,
  breakup: 0x7762726c,
  plague: 0x77706c67,
  plagueKill: 0x77706b6c,
  famine: 0x7766616d,
  fall: 0x7766616c,
  collapse: 0x77636f6d,
  rise: 0x77726973,
} as const
