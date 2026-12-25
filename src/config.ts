export const ART_SCALE = 3
export const SPACE_COLOR = '#05060b'

export const SIM = { G: 50, dt: 1 / 60, softening: 2 } as const

export const RADIUS_FACTOR: Readonly<Record<number, number>> = {
  0: 1.0,
  1: 1.6,
  2: 2.2,
  3: 0.8,
  4: 1.2,
  5: 0.5,
  6: 0.3,
  7: 0.5,
  8: 0.3,
  9: 0.3,
}

export const LIMITS = { maxBodies: 6000, maxDust: 2500 } as const

export const COLLISION = { cellSize: 16 } as const

export const ACCRETION = {
  stick: 2.6,
  damp: 0.15,
  starMass: 12,
  freshAge: 3,
  starStick: 3,
  starHitScale: 0.03,
  settleStart: 30,
  settleEnd: 90,
  oldHitFactor: 0.1,
  dustDust: 'merge' as 'merge' | 'none',
} as const

export const GALAXY_A = {
  compactAccretes: false,
  holeFriction: 1,
  holeFrictionMass: 0,
  starPass: 0.25,
  wind: 0.5,
  wdLimit: 4.2,
  nsLimit: 7,
  remnantHz: 2,
  take: 0.2,
  hold: 1,
  margin: 1.25,
  passes: 3,
  mergeReach: 0.5,
} as const

export const STAR_GROWTH = {
  protostarAge: 5,
  rockyShare: 0.1,
}

export const GAME_SIM = { G: 3.3, dt: 1 / 30, softening: 4, theta: 1.4 } as const

export const COSMIC = { radius: 1200, dmMass: 15, gasMass: 2.5 } as const

export const EXPANSION = { lambda: 5e-6, boundaryRadius: 3600, boundaryStiffness: 0.001 } as const

/* The expanding periodic box, the one universe. a(t) = F(t + timeOffset) / F(timeOffset) with F(s) = sinh(1.5 lateHubble s)^(2/3). The box is a local group: twice the old 3,600 box's area at the same density, with dark grains twice as heavy so the early body count holds. Its modes span minWave..maxWave (no wave longer than a third of the box, so several halos grow instead of one) with power per ln k tilted as k^tilt (red, so the web shows threads). Gas starts at today's density; the rest of the baryon budget (dark : baryons = darkPerBaryon) waits in a reservoir that halos accrete as they grow (feedGain per unit of dark growth) and that cools onto them over coolTime, the whole box no faster than coolRate a^-coolSlope mass per second (hot gas thins as the box grows). Halos here are deeper than the parked default: a dark grain within haloReach r_t whose energy is below haloCapture times -GM/r_t is captured, and haloDrain of the captured grains merge into the analytic halo per census. Spawners leave bodyMargin bodies free under LIMITS.maxBodies, so a crunch's packed bursts stay under the cap. */
export const COSMOS = {
  size: 5091,
  timeOffset: 305,
  lateHubble: 3e-4,
  delta: 0.32,
  minWave: 450,
  maxWave: 1700,
  tilt: -1,
  jitter: 0.15,
  dmCount: 2250,
  dmMass: 30,
  gasCount: 2292,
  darkPerBaryon: 2.5,
  feedGain: 0.8,
  coolTime: 300,
  feedJitter: 10,
  feedSeconds: 1,
  seamSeconds: 5,
  seamBins: 64,
  coolRate: 15.5,
  coolSlope: 0.75,
  haloCapture: 0,
  haloReach: 1.5,
  haloDrain: 0.5,
  bodyMargin: 60,
}

/* Discs in the box. Stars, white dwarfs, neutron stars and holes are softened at `softening` and everything else at GAME_SIM.softening; a pair takes the larger of its two, so the forces stay equal and opposite. Gas cools only along the line of centres of each pair, which keeps its angular momentum. Quasar rain swirls with the sense of its host's spin instead of a coin flip. Settled gas in a rotating disc forms stars (checked `starHz` times a second): around a grain, the gas within `starRadius` must hold `starMass`, turn at a vorticity of at least `starSpin`, and pass a Toomre-like test sigma |vorticity| / (pi G Sigma) <= `starQ`; such a grain forms a star with e-folding time `starTime`, gathering gas within `starGather`. */
export const DISCS = {
  softening: 16,
  starHz: 1,
  starRadius: 40,
  starMass: 15,
  starSpin: 0.05,
  starQ: 3,
  starTime: 60,
  starGather: 20,
}

/* The fate of the box (?fate=...). Every fate follows Lambda's a(t) through `from` seconds, then its own branch with a and H continuous. Freeze: matter only, a = a_s (1 + 1.5 H_s tau)^(2/3), slowing forever. Crunch: a closed cycloid that turns around at `turnaround` s and ends when a falls back to `endScale` (the bang's box, which every cell size and link already handles). Rip: Lambda times a phantom factor (T / (T - tau))^power e^(-power tau / T), T = at - from, so H grows as power / (at - t) toward a rip at `at` s. The background tide a''/a tears bound things by itself; ripGalaxies fires when it passes galaxyTide (1/s^2, a quarter of a galaxy's bound stars loose in the probe) and ripSystems at systemTide (G M / x^3 of a world about 3 units from a star of mass 5). The end comes when H dt reaches endStep or a reaches maxScale (gas lattice keys need L / 8 < 2^20). */
export const FATE = {
  from: 60,
  crunch: { turnaround: 1800, endScale: 1 },
  rip: { at: 3900, power: 0.5, galaxyTide: 1e-3, systemTide: 0.5, endStep: 0.05, maxScale: 1000 },
}

export const DUST_CAP = {
  growth: 1.07,
  ejectaMinMass: 0.25,
  ejectaMaxMass: 2,
  ejectaSpeed: 3,
  ejectaEscapeFactor: 1.2,
} as const
/* A hole takes a body in contact (within radiusScale of the radius sum) slower than absorbStick times the pair's escape speed; a star must be slower than starAbsorbStick, so settled stars on core orbits pass the hole and only slow ones are taken. */
export const BLACK_HOLE = {
  formationMass: 150,
  absorbStick: 1,
  starAbsorbStick: 0.5,
  radiusScale: 0.3,
  retain: 0.5,
  jetSpeedFactor: 1.5,
  jetSpread: 0.15,
  jetPrecess: 0.05,
  jetRateHz: 4,
} as const

export const STELLAR = {
  enabled: true as boolean,
  tauRef: 3600,
  massRef: 12,
  exponent: 2.5,
  minLifetime: 20,
  giantFrom: 0.9,
  wdMax: 35,
  nsMax: 60,
  wdBase: 1.5,
  wdSlope: 0.1,
  wdLimit: 4.2,
  nsMass: 4.2,
  bhFraction: 0.35,
  nebulaSpeed: 0.8,
  supernovaSpeed: 6,
  rateHz: 2,
  envelopeEscapeFactor: 1.2,
  envelopeDepositCount: 6,
  envelopeDepositClear: 5,
  envelopeDepositReach: 60,
}
export const COOLING = {
  radius: 40,
  rate: 1.5,
  rateHz: 10,
  minDarkMass: 0,
  haloDrag: 0.2,
  haloDragMode: 'radial' as 'full' | 'radial',
  haloDragMinDark: 60,
  mode: 'pairs' as 'pairs' | 'grid',
  cell: 12,
  gridRate: 0.5,
} as const
export const FEEDBACK = { radius: 0, age: 30 } as const
export const PRESSURE = { soundSpeed: 0, cell: 8, hiiSoundSpeed: 0, hiiRadius: 3, hiiMaxAge: 1e9 }
export const STAR_FORMATION = {
  radius: 20,
  densityMass: 15,
  timescale: 40,
  maxDispersion: 2,
  minStarMass: 1,
  minDarkMass: 0,
  darkRadius: 40,
  mode: 'pairs' as 'pairs' | 'grid' | 'jeans',
  jeansFactor: 1,
  gridDensity: 1,
  efficiency: 0.05,
  maxStarMass: 40,
  gatherRadius: 10,
  salpeterSlope: 2.35,
  imfMinMass: 2.5,
} as const
export const INFLOW = { boundFactor: 0.6, spinFactor: 0.5 } as const

export const PLANET_SYSTEMS = { enabled: true as boolean }

/* Moons and rogue planets (LB-8 P1m, design 2026-11-26-powers 2.6, advisor starting values). H22 density of Earth's, mass density x R^3; H23 tidal heat bands, an ocean from oceanHeat, a giant's moon volcanic from volcanicHeat; H24 an icy moon this big keeps a radiogenic ocean; H25 natural life candidates per record; H26 none: no moon or rogue minds in this build (owner 2026-11-26), so their ladders stop at surfaceTop (land) and iceTop (many-celled); H27 air from this escape-to-thermal ratio; H28 the keyed chance a rocky moon is wet. H29, a rogue's ocean, is the classifier's own ICY_OCEAN_MASS. */
export const MOONS = {
  rockyDensity: 0.7,
  icyDensity: 0.35,
  oceanHeat: 0.3,
  volcanicHeat: 10,
  radiogenicRadius: 0.4,
  maxLife: 6,
  surfaceTop: 6,
  iceTop: 5,
  airQ: 0.4,
  rockyWet: 0.3,
} as const

export const BINARY = {
  fractionLowMass: 4,
  fractionMidMass: 12,
  fractionHighMass: 30,
  fractionLow: 0.25,
  fractionMid: 0.45,
  fractionHigh: 0.7,
  twinFraction: 0.2,
  minMassRatio: 0.2,
  separation: {
    close: { min: 0.02, max: 0.12 },
    mid: { min: 1, max: 30 },
    wide: { min: 60, max: 400 },
  },
  closeShare: 0.15,
  midShare: 0.5,
  maxEccentricity: 0.6,
  circumbinaryFactor: 3,
  sTypeFactor: 0.3,
  shellRef: 0.05,
  mdot: 0.001,
  chandra: 5,
  novaEta: 0.4,
  novaEtaCore: 3.5,
} as const

export const HALOS = {
  concentration: 6,
  minGrains: 40,
  stablePasses: 3,
  overlap: 0.5,
  sizeFactor: 12,
  drainShare: 0.25,
  friction: 1,
  censusSeconds: 10,
  maxHalos: 16,
} as const

/* Sim-side galaxy records (LB-62), one per halo: a star belongs to the halo it sits deepest in, out to reach halo radii; a record is established once it has held minStars stars for holdSeconds, and big at bigStars stars. */
export const GALAXY_RECORDS = {
  reach: 3,
  minStars: 12,
  holdSeconds: 30,
  bigStars: 80,
  rateHz: 0.5,
} as const

export const SMBH = {
  share: 0.1,
  floorMass: 150,
  centralFraction: 0.25,
  censusHz: 0.5,
  shockCooling: 1,
  rainTime: 60,
  rainDistance: 700,
  rainSpread: 0.08,
} as const

export const TDE = { hillsMass: 400 } as const
export const STRIP = { scale: 0.1, k: 1 / 3, maxRange: 6, rateHz: 2, ratioMin: 0.6, ratioMax: 1.6, edgeX: 2, outerPower: 0.15 } as const
export const ROGUE = {
  maxActive: 160,
  mass: 0,
  radius: 0.2,
  kick: 0.5,
  angleJitter: 0.1,
  hostCapture: 0.1,
  supernovaChance: 0.5,
  mergerChance: 0.3,
  swallowChance: 0.3,
  selfCaptureWindow: 10,
  /* Seconds a giant loosed from a wide orbit is left alone by every star and black hole. */
  wideShelter: 120,
  unbindFactor: 1.5,
} as const

const MINDS_PASS = 0.92
const ICE_MINDS_FACTOR = 0.65

/* The life ladder (LB-7, design 2026-11-24 section 12), in game seconds (1 Gyr = 360 s). Each rung needs build + mean x Exp(1) of effective habitable time and a pass chance (a failed pass stalls the world until a lethal setback or a nudge re-draws it). Rung 1 microbes, 2 photosynthesis, 3 oxygen, 4 complex cells, 5 many-celled, 6 land, 7 minds. The under-ice ladder skips 2, 3 and 6. Minds pass is mindsPass on the surface and mindsPass x iceMindsFactor under ice. Minds arrive no sooner than mindsFloor (+-mindsFloorJitter, keyed) after the start of the continuous habitable run. A tidally locked surface world takes lockSlow times longer and waits flareAge after its star's birth before rung 2. A tier 3 hit leaves microbes with chance deepSurvive. A 10 km hit (clockFlux, per game second at the floor) costs clockDelta seconds of progress. Calibrated by replay on the 6,000-cap sim with bare 0.03 (scripts/lifeTune.ts: 0.115 per 3-Gyr world at 60 min, 24% of minds under ice, first-minds medians 33 to 34 min); provisional until the sim confirms it. */
export const LIFE = {
  mindsPass: MINDS_PASS,
  iceMindsFactor: ICE_MINDS_FACTOR,
  surface: [
    { rung: 1, build: 0, mean: 180, pass: 1 },
    { rung: 2, build: 90, mean: 230, pass: 0.95 },
    { rung: 3, build: 110, mean: 36, pass: 1 },
    { rung: 4, build: 70, mean: 110, pass: 0.85 },
    { rung: 5, build: 180, mean: 270, pass: 0.9 },
    { rung: 6, build: 18, mean: 18, pass: 0.95 },
    { rung: 7, build: 70, mean: 90, pass: MINDS_PASS },
  ],
  ice: [
    { rung: 1, build: 0, mean: 360, pass: 1 },
    { rung: 4, build: 180, mean: 540, pass: 0.3 },
    { rung: 5, build: 180, mean: 720, pass: 0.5 },
    { rung: 7, build: 180, mean: 360, pass: MINDS_PASS * ICE_MINDS_FACTOR },
  ],
  mindsFloor: 1800,
  mindsFloorJitter: 0.15,
  timeScale: 1,
  lockSlow: 1.5,
  flareAge: 360,
  deepSurvive: 0.85,
  clockDelta: 3.6,
  clockFlux: 0.023,
  /* How many times faster carried life (the pilot's boots) climbs up to land. */
  carriedSpeed: 512,
  /* Carried life's own step from land to minds, with no floor: 0.6 Gyr plus 0.2 Gyr of wait on average. */
  carriedMinds: { build: 216, mean: 72 },
} as const

/* LB-8's hand on rocky and icy planets (design 2026-11-26-powers.md, section 7; the advisor's starting values): spark costs, the shield's window in bins with its renewal share and its lead in wall seconds at the commanded rate, the light share of one climate step and the steps allowed each way, the organics credit in effective habitable seconds, and the mass under which a comet sterilises a rocky world. */
export const HAND = {
  cost: { delivery: 2, reset: 3, shield: 1, climate: 2, minds: 4 },
  shieldBins: 100,
  renewShare: 0.25,
  leadSeconds: 0.25,
  climateFlux: 0.94,
  climateSteps: 2,
  organics: 60,
  sterileMass: 0.5,
} as const

/* LB-129's hold before a watched fall (worker pacing only, never state): the world clock stops at the hit year minus `leadYears` and then runs at no more than `yearsPerSecond` world-years per wall second until the hit lands or the page lets go. */
export const IMPACT_WATCH = { leadYears: 10, yearsPerSecond: 1 } as const

export const WORLD_SCALE_DEFAULT = 1.5
export const VOID_CONTRAST_DEFAULT = 0.08
export const WORLD = { scale: WORLD_SCALE_DEFAULT, voidContrast: VOID_CONTRAST_DEFAULT, voidModes: 8, voidMin: 0.5, voidMax: 1.5 }
