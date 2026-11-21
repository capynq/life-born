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

export const BANG = {
  initialDust: 400,
  inflationDuration: 1.2,
  discRadius: 320,
  clumpCountMin: 4,
  clumpCountMax: 7,
  clumpFraction: 0.6,
  clumpRadiusMin: 18,
  clumpRadiusMax: 45,
  rotationFraction: 0.75,
  radialFraction: 0.08,
  noiseFraction: 0.12,
  clumpDispersion: 0.3,
} as const

export const HALO = { velocity: 4, coreRadius: 220 } as const

export const LIMITS = { maxBodies: 5000, maxDust: 2500 } as const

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
  starPass: 1,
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
  keepBirthMass: true as boolean,
  protostarAge: 5,
  compactAccretes: true as boolean,
  rockyShare: 0.1,
}

export const GAME_SIM = { G: 3.3, dt: 1 / 30, softening: 4, theta: 1.3 } as const

export const GRAVITY = { blockSteps: false, eta: 0.25, maxRung: 2, speedEta: 0.25 }

export const COSMIC = {
  radius: 1200,
  dmCount: 1000,
  dmMass: 15,
  gasMass: 2.5,
  gasCount: 400,
  modes: 32,
  minWavelength: 450,
  maxWavelength: 900,
  spectralIndex: 1.0,
  displacementRms: 0.05,
  growthRate: 0.05,
  hubbleFraction: 0.5,
  spinFraction: 0.3,
  inflationDuration: 1.5,
} as const

export const EXPANSION = { lambda: 5e-6, boundaryRadius: 3600, boundaryStiffness: 0.001 } as const

export const COSMOS_BY_DEFAULT = true

/* The expanding periodic box, the default universe (?cosmos=0 keeps the legacy one). a(t) = F(t + timeOffset) / F(timeOffset) with F(s) = sinh(1.5 lateHubble s)^(2/3). The box is a local group: twice the old 3,600 box's area at the same density, with dark grains twice as heavy so the early body count holds. Its modes span minWave..maxWave (no wave longer than a third of the box, so several halos grow instead of one) with power per ln k tilted as k^tilt (red, so the web shows threads). Gas starts at today's density; the rest of the baryon budget (dark : baryons = darkPerBaryon) waits in a reservoir that halos accrete as they grow (feedGain per unit of dark growth) and that cools onto them over coolTime, the whole box no faster than coolRate a^-coolSlope mass per second (hot gas thins as the box grows). Halos here are deeper than the parked default: a dark grain within haloReach r_t whose energy is below haloCapture times -GM/r_t is captured, and haloDrain of the captured grains merge into the analytic halo per census. Spawners leave bodyMargin bodies free under LIMITS.maxBodies, so a crunch's packed bursts stay under the cap. */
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

/* Discs in the box. Stars, white dwarfs, neutron stars and holes are softened at `softening` and everything else at GAME_SIM.softening; a pair takes the larger of its two, so the forces stay equal and opposite. Gas cools only along the line of centres of each pair (`coolAlongLine`), which keeps its angular momentum. Quasar rain swirls with the sense of its host's spin (`hostRain`) instead of a coin flip. Settled gas in a rotating disc forms stars (checked `starHz` times a second): around a grain, the gas within `starRadius` must hold `starMass`, turn at a vorticity of at least `starSpin`, and pass a Toomre-like test sigma |vorticity| / (pi G Sigma) <= `starQ`; such a grain forms a star with e-folding time `starTime`, gathering gas within `starGather`. */
export const DISCS = {
  softening: 16,
  coolAlongLine: true as boolean,
  hostRain: true as boolean,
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
export const BLACK_HOLE = {
  formationMass: 150,
  absorbStick: 1,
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
  envelopeEscapes: true as boolean,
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
export const INFLOW = {
  baseRate: 1.5,
  radius: 1800,
  speed: 10,
  spread: 0.08,
  swirl: 2,
  filaments: 4,
  mode: 'halos' as 'origin' | 'halos',
  targets: 3,
  haloDistance: 1.5,
  speedMode: 'bound' as 'fixed' | 'bound',
  boundFactor: 0.6,
  spinFactor: 0.5,
} as const

export const PLANET_SYSTEMS = { enabled: true as boolean }

export const BINARY = {
  enabled: true as boolean,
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
  enabled: false as boolean,
  concentration: 6,
  minGrains: 40,
  stablePasses: 3,
  overlap: 0.5,
  sizeFactor: 12,
  drainShare: 0.25,
  friction: 1,
  mergeFraction: 0.25,
  censusSeconds: 10,
  maxHalos: 16,
} as const

export const SMBH = {
  enabled: true as boolean,
  share: 0.1,
  floorMass: 150,
  hostLink: 89.5,
  hostMinStars: 12,
  centralFraction: 0.25,
  censusHz: 0.5,
  friction: 0,
  frictionMass: 300,
  shockCooling: 1,
  fullRule: 'vent' as 'vent' | 'decline' | 'feedback',
  rainTime: 60,
  rainDistance: 700,
  rainSpread: 0.08,
} as const

export const TDE = { hillsMass: 400 } as const
export const STRIP = { scale: 0.1, k: 1 / 3, maxRange: 6, rateHz: 2, ratioMin: 0.6, ratioMax: 1.6 } as const
export const ROGUE = {
  maxActive: 64,
  mass: 0,
  radius: 0.2,
  kick: 0.5,
  angleJitter: 0.1,
  hostCapture: 0.1,
  supernovaChance: 0.5,
  mergerChance: 0.3,
  swallowChance: 0.3,
  selfCaptureWindow: 10,
  unbindFactor: 1.5,
} as const

export const WORLD_SCALE_DEFAULT = 1.5
export const VOID_CONTRAST_DEFAULT = 0.08
export const WORLD = { scale: WORLD_SCALE_DEFAULT, voidContrast: VOID_CONTRAST_DEFAULT, voidModes: 8, voidMin: 0.5, voidMax: 1.5 }
