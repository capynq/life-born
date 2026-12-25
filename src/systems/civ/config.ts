/* LB-9 civilisations, the pure model (C1). Starting values from the design's advisor table (docs/design/2026-11-25-civilisations.md, section 2.9), each under its id. All provisional: C2 replays and refits them. Times are world years unless a name says Myr or Gyr. */
export const CIV = {
  /* A1 rise, minds to farms: base + Exp(mean) */
  riseBase: 3e6,
  riseMean: 6e6,
  /* A2 farming age */
  farmBase: 6000,
  farmMean: 4000,
  /* A3 industrial age, and the filter opening this far into it */
  industry: [150, 300],
  filterIn: [60, 200],
  /* A4 leap wait: base + Exp(mean), x ice under ice */
  leapBase: 300,
  leapMean: 2000,
  leapIce: 5,
  /* A5 ship speed as a fraction of c; A6 parsecs per map unit */
  shipC: 0.01,
  pcPerUnit: 50,
  lyPerPc: 3.26156,
  /* A7 settle delay after arrival */
  settleDelay: 1000,
  /* A8 reach in map units */
  reach: 40,
  /* A9 target weight rich^richPow x exp(-d / distScale); share logistic with e-fold shareFold Myr from shareStart */
  richPow: 1.5,
  distScale: 16,
  shareFold: 2,
  shareStart: 0.05,
  /* A10 settle rate per Myr: settleRate x R x (1 + min(lights, settleSat) / settleSat) */
  settleRate: 0.05,
  settleSat: 8,
  /* A11 richness factors. zMin 0.6 (C2 replay, was 0.3): the first minds come on metal-poor stars, and at 0.3 a lone poor home light starved a new civ within a game-minute */
  rich: { belt: 0.5, giant: 0.3, icy: 0.2, zMin: 0.6, zMax: 2, heavy: 1.2 },
  /* A12 home pattern rates per kyr (lengths in the pattern table): famine x (1 - P), plague x C (WORLDWIDE on), war x T, uprising x (1 - K) T, golden x P K, stagnation x K (1 - T), boom x P */
  homeRates: { famine: 0.5, plague: 0.3, war: 1, uprising: 1, golden: 0.3, stagnation: 0.2, boom: 0.2 },
  /* A13 star pattern rates per Gyr: boom x P K, golden x P K (1 - T), trade boom x P (link share), civil war x T (1 - K / 2), breakaway x (1 - K) T, stagnation x K (1 - T) when old; a dark age at `dark` while P <= darkP; the inward uprising x (1 - K) T */
  starRates: { boom: 4, golden: 2, trade: 2, civilWar: 2, breakaway: 3, stagnation: 1.5, dark: 20, uprising: 2 },
  /* A14 production rich per Myr, use per Myr, storage and shortage in Myr of use, the stock a new light starts with */
  use: 0.8,
  storeMyr: 50,
  shortMyr: 2,
  stockStartMyr: 20,
  /* A15 trade: links per light and the flow share of the gap */
  links: 4,
  flow: 0.25,
  /* A16 shortage turning point: this share of lights short for this long */
  shortageShare: 0.25,
  shortageMyr: 20,
  /* A17 conflict chance per border-link update with a short side, times takeMul after Take */
  conflict: 0.002,
  takeMul: 10,
  /* A18 ask deadline */
  deadline: 60,
  /* A19 filter: restraint weight base + caution x w; the Fall chance by option; the Fall's home dark age */
  restraintBase: 0.35,
  restraintCaution: 0.5,
  fallRestraint: 0.08,
  fallRace: 0.25,
  raceLeap: 0.5,
  fallYears: [2000, 5000],
  /* A20 leap: go weight base + drive x w, x ice under ice */
  goBase: 0.3,
  goDrive: 0.6,
  goIce: 0.5,
  /* A21 contact options; union only at this size ratio */
  contact: [0.65, 0.25, 0.1],
  unionRatio: 3,
  /* A22 crisis triggers: a lost light holding this share of the civ, the home warning horizon */
  crisisShare: 0.2,
  crisisWarnMyr: 100,
  /* H14 to H16 (powers design 2.4): a lost seat world costs P x seatLossP and K x seatLossK; a lost world is safe to return to returnCalm game-s after its system's last large hit and returnDelayMyr after the loss */
  seatLossP: 0.7,
  seatLossK: 0.8,
  returnCalm: 36,
  returnDelayMyr: 10,
  /* A23 drifts per Myr (tGap 0.0006 from the C2 replay, was 0.0005: breakaways 10 to 25 by 90 min): K toward kTarget - kSize x log2(lights / 8) at kRate; T up tShort x short share and tGap x log2(lights / 8) (core-versus-edge gaps, design 2.2; a C1 gap fill), down tFall; P relaxes to mean stock / cap over pRelaxMyr */
  kTarget: 0.8,
  kRate: 0.001,
  kSize: 0.05,
  tShort: 0.01,
  tFall: 0.002,
  tGap: 0.0006,
  pRelaxMyr: 50,
  /* A24 dusk: Weibull scale and shape (3 from the C2 replay, was 2: fewer young civs reach their dusk, median 3.5 Gyr); an Endure at dusk fades over fadeYears */
  duskScale: 4e9,
  duskShape: 3,
  fadeYears: [200e6, 500e6],
  /* A25 brink weights by cause, over [endure, ascend, scatter, fall, flee] */
  brink: {
    dusk: [0.5, 0.2, 0.3, 0, 0],
    collapse: [0.5, 0, 0.1, 0.4, 0],
    home: [0, 0, 0, 0.4, 0.6],
  },
  /* A26 traits: drive and caution ~ U(0, 1), keyed by the civ at its founding; a breakaway draws its own */
  traits: [0, 1],
  /* A27 remnant hosts */
  wdShare: 0.3,
  wdRich: 0.5,
  hopShare: 0.8,
  /* A28 breakaway: the smallest cluster, lights relabelled per step */
  splitMin: 10,
  splitBatch: 8,
  /* A29 civ-tier stride in steps, coarser per strideLive live civs */
  stride: 32,
  strideLive: 64,
  /* Probes (design 2.5b): Voyager-like, probeVoyagers one-shot probes at the space-age home stage to the nearest live lights; self-replicating from the starfaring leap, probeChildren per arrival to the nearest lights the maker has not visited, each failing at probeFail, at most probeGens generations, probeMarks marks and probeFlight in flight per maker. Speed probeC of c, the design's floor: C2 measured stranded homes 113/437/292 units from the nearest live light at p50 (seeds 1/2/3) and 465/2,850/1,276 at p90, so 0.001 c marks first in 0.1 to 0.4 game-min at p50 and within 2.8 at p90 (3 to 6 min would need about 5e-5 to 1e-4 c). Marks never settle; they fade when the maker ends. */
  probeVoyagers: 3,
  probeChildren: 2,
  probeFail: 0.2,
  probeGens: 5,
  probeMarks: 30,
  probeFlight: 8,
  probeC: 0.001,
  /* Voyagers fly at voyagerC (first mark 3 to 6 game-min out at the C2 p50 stranded gaps, 1 unit = 163 ly). Each replicator child waits a build pause drawn uniform in probePause years before it flies (C2 round 4: 20 to 60 game-s, 1 game-s = 2.78 Myr). */
  voyagerC: 0.00006,
  probePause: [5.56e7, 1.667e8],
  /* A30 faster than light (C7, not modelled in C1): chance at the leap or the dusk, theft at contact, hop multiplier */
  ftl: { chance: 0.03, theft: 0.2, hops: 100 },
  /* A31 load weights in units of 10 ns, refit in C3: the speedLock track (seed 1, 6 helpers) puts the civs at +21 us per step at 60 min (401 settled lights) and +66 us at 90 (1,124 settled, about 3,000 links; about 18 us of it the light refresh), against a same-tree noise pair of 0.7%; an in-situ timing of the light tier alone gives 1.7 per light and 0.4 per link at the floor. The unit budget, cadence bounds and the share of the budget lights may take when they coarsen */
  load: { light: 4, link: 1.5, budget: 8000, cMin: 4, cMax: 256, lightShare: 0.75 },
  /* Floors: brink when K or P sits at or under its floor for floorMyr; a dark age at P darkP or under; overreach when lights exceed overreach x K */
  kFloor: 0.05,
  pFloor: 0.05,
  floorMyr: 20,
  darkP: 0.15,
  overreach: 40,
  /* Gaps the design leaves open, filled with the simplest reading (listed in the C1 report) */
  oldMyr: 300,
  healYears: 200,
  crisisOptions: [0.5, 0.5],
  shortageOptions: [0.4, 0.4, 0.2],
  civilReunite: 0.6,
  tradeBoomShortage: 0.5,
  pairTrade: 0.7,
} as const

/* Why a people may ask the player (CivWorld.askers, one bit each): the key on its card, or a saved home world. */
export const ASKER = { key: 1, world: 2 } as const

export const STAGE = { rising: 0, settled: 1, worldwide: 2, spacefaring: 3, starfaring: 4, inward: 5, ended: 6 } as const

export const TP = { filter: 0, leap: 1, contact: 2, crisis: 3, shortage: 4, brink: 5 } as const
export const TP_COUNT = 6

export const OPTION = {
  restraint: 0,
  race: 1,
  go: 0,
  stay: 1,
  trade: 0,
  border: 1,
  union: 2,
  shelter: 0,
  flee: 1,
  tradeHarder: 0,
  seekRich: 1,
  take: 2,
  endure: 0,
  ascend: 1,
  scatter: 2,
  fall: 3,
  brinkFlee: 4,
} as const

export const BRINK_CAUSE = { dusk: 0, collapse: 1, few: 2, home: 3 } as const

/* Why a civ ended. physics: the world died before the leap or the universe halted, the two exceptions to the end rule. */
export const END = { self: 1, cosmic: 2, other: 3, faded: 4, worldLost: 5, universe: 6 } as const

export const KEY = {
  found: 1,
  stage: 2,
  homePattern: 3,
  patternEnd: 4,
  tpOpen: 5,
  tpDecide: 6,
  launch: 7,
  settle: 8,
  abandon: 9,
  dusk: 10,
  fade: 11,
  probe: 12,
} as const

export const RELATION = { met: 0, trade: 1, border: 2, kin: 3 } as const

export const SALT = {
  rise: 0x63726973,
  farm: 0x63666172,
  industry: 0x63696e64,
  filterIn: 0x6366696e,
  leap: 0x636c6570,
  homeWait: 0x63687774,
  homePick: 0x6368706b,
  length: 0x636c656e,
  cover: 0x63636f76,
  pattern: 0x63706174,
  patternPick: 0x63707063,
  tp: 0x63747030,
  fall: 0x6366616c,
  traits: 0x63747274,
  dusk: 0x6364736b,
  launch: 0x636c6e63,
  source: 0x63737263,
  target: 0x63746774,
  conflict: 0x63636e66,
  split: 0x6373706c,
  civil: 0x6363766c,
  pair: 0x63706172,
  phase: 0x63706873,
  fade: 0x63666164,
  boom: 0x63626f6d,
  probe: 0x6370726f,
} as const

export const LIGHT_FLAG = { short: 1, faction: 2, capital: 4 } as const

/* W5, the energy ladder (world-sim design 11.2 and 11.3): the share of a star's light a civ has captured, per graph light, and the home world's ring. A tenth of a swarm takes tenthMyr / P Myr at the home star; a settled light gains lightRate times the home rate, times its richness; a derelict loses a tenth per decayMyr; production is x (1 + bonus x swarm). The design's first values (80, 40 and 4 for the three rates) put 88% of live civs at rung II by 60 game-min and a thousand lights at a half by 120, since P sits at 1 for most civs; the tune on seeds 1 to 3 (docs/design 11.6 targets) settled on 700, 100 and 0.5. */
export const SWARM = {
  homeStartMyr: 200,
  homeP: 0.5,
  homeK: 0.4,
  homeTenthMyr: 700,
  inwardStartMyr: 100,
  inwardP: 0.4,
  inwardTenthMyr: 100,
  lightHeldMyr: 300,
  lightShare: 0.6,
  lightHomeSwarm: 0.5,
  lightRate: 0.5,
  decayMyr: 400,
  bonus: 0.5,
  half: 0.5,
  ringMyr: 300,
  ringInward: 2,
  habitats: 12,
} as const

/* LB-133 traffic: the recent-launch log. Every settle launch and probe departure is kept for LAUNCH_LOG.seconds game-s of the civ clock after it leaves (30 steps a game-s, 2.5e6 / 27 years a step, so 2.78 Myr a game-s whatever the player's pace), at most LAUNCH_LOG.keep held (probes that wait out a build pause are held from the moment they are keyed) and LAUNCH_LOG.cap shown a frame. A colony flight lasts 0.01 to 0.23 game-s, so the window holds every flight of a busy universe (about 3 launches a game-s at the measured peak, so about 24 rows) a long time after it lands. The host runs at most 128 steps a tick (SimHost MAX_STEPS_PER_TICK) and posts a frame each tick, so 240 steps (8 game-s) keep a launch for about two ticks at the fastest stop. Pacing data: unsaved, outside every digest. */
export const LAUNCH_LOG = { seconds: 8, cap: 96, keep: 256, windowYears: 8 * 30 * (2_500_000 / 27) } as const
