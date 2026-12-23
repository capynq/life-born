/* What sets one painting of a kind apart from the next (LB-138). A pair is a range its traits are spread over, evenly by the painting's number; a single number is the same for the whole kind, or the share of its paintings that have the thing. Lengths are shares of the painting's radius, angles radians. */

/* Fractions of irrational numbers: steps of these spread any count of paintings evenly, each trait in its own order. */
export const SPREADS = [0.414214, 0.732051, 0.236068, 0.645751, 0.316625, 0.605551, 0.123106, 0.358899, 0.795832, 0.385165, 0.567764, 0.082763] as const

/* How many salts a painting draws its noises with. */
export const SALTS = 8
/* A wall weaker than this is left out. */
export const FAINT = 0.01
/* One side of a neutron star's cloud is heavier; nearer the middle than this the sides are not told apart. */
export const LEAN_FROM = 0.3

/* Gas that is thicker in places: noise at a scale, in its own layer `at`, from `floor` up by at most `gain`. */
export interface Patch {
  scale: number
  at: number
  floor: number
  gain: number
}

/* A swing of an outline. */
export interface Wave {
  size: number
  scale: number
  at: number
}

/* Light threads that run out of a wall: never evenly, and on some sides only. */
export const RAYS_OUT = { patch: 1.6, patchFrom: 0.38, patchTo: 0.66, sharp: 2.2, fade: 0.06 } as const
export const HALO = { patch: 1.7, wisp: 5, lip: 0.09, wave: 0.16, from: 0.36, to: 0.62 } as const
export const GAP_SOFT = 0.3
export const GAP_FRAY = 0.7

/* The collapse to a neutron star: a bag of filaments, full to near the middle, with a cold glow between them. */
export const CRAB = {
  squash: [0.66, 0.98],
  rim: [0.78, 0.92],
  lump: [0.1, 0.34],
  lumpScale: [1.4, 3.2],
  web: [2.1, 4.4],
  hollow: [0.1, 0.3],
  /* 0 a fine web, 1 long filaments from the middle out. */
  long: [0, 1],
  longScale: [3.2, 6],
  glow: [0.16, 0.4],
  lean: [0.05, 0.4],
  rays: [0.04, 0.24],
  rayScale: [3.5, 7],
  knots: 0.4,
  knotCells: 17,
  knotShine: 0.7,
  halo: 0.25,
  haloRim: 0.84,
  haloTo: 1.1,
  haloShine: 0.42,
  rayShine: 0.8,
  sharp: 5,
  gain: 1.05,
  /* The long filaments: how they bend, how sharp they are beside the web, and what the web keeps between them. */
  runBend: 1.6,
  runSharp: 0.6,
  runShare: 0.85,
  webShare: 0.35,
  clearFrom: 0.4,
  clearTo: 0.25,
  shellPatch: { scale: 3, at: 1, floor: 0.4, gain: 1 },
  glowPatch: { scale: 2, at: 0, floor: 0.45, gain: 1 },
  glowMiddle: 1.15,
  glowFalls: 0.5,
  far: 0.6,
  face: 0.55,
  limb: 0.17,
  rimAt: 0.95,
  rimWidth: 0.05,
  rimShare: 0.4,
} as const

/* The collapse to a black hole: most of the shell is gone, and what is left is torn arcs on one side, with streamers. */
export const TORN = {
  rim: [0.72, 0.86],
  squash: [0.75, 1],
  half: [0.9, 1.9],
  thick: [0.2, 0.4],
  arcs: [1.6, 3.99],
  step: [0.15, 0.22],
  shift: [0.02, 0.14],
  streak: [5, 9],
  streakAcross: 2.2,
  streamers: [0.12, 0.34],
  streamScale: [4, 8],
  smoke: [0.3, 0.6],
  smokeScale: [2.4, 4],
  lump: 0.16,
  lumpScale: 1.8,
  lumpFalls: 0.3,
  gain: 1.25,
  /* An arc is sharp outside, crested, with gas behind it; each next one is shorter, dimmer and swung to the other side. */
  edge: 0.022,
  crest: 0.35,
  gas: 0.6,
  gasFrom: 0.42,
  swing: 0.35,
  shorter: 0.18,
  dimmer: 0.2,
  streakShare: 0.6,
  streakSharp: 2.4,
  net: 4.2,
  netAt: 0.3,
  netShare: 0.5,
  netSharp: 3,
  runFloor: 0.25,
  runGain: 1.05,
  streamShine: 0.85,
  smokeAt: 2,
  smokePatch: [0.38, 0.72],
  smokeIn: [0.25, 0.6],
  smokeOut: [1.05, 0.8],
  wispAt: 0.5,
  wispScale: 1.4,
  wispSharp: 2.2,
  wispFloor: 0.25,
  wispGain: 1.1,
} as const

/* A white dwarf blown up whole: a round ball of soft billows, in shells one inside the other, with a thin rim round a part of it. */
export const FLUFF = {
  rim: [0.84, 0.96],
  banks: [1, 2.99],
  step: [0.3, 0.42],
  thick: [0.09, 0.17],
  billow: [3.4, 6],
  flat: 0.3,
  swell: [0.2, 0.5],
  body: [0.14, 0.4],
  shells: [0.35, 0.65],
  lean: [0, 0.55],
  mix: [0.25, 0.75],
  patch: [0.9, 1.9],
  rimHalf: [0.8, 2.4],
  rimAt: 0.985,
  rimWidth: 0.02,
  rimShine: 0.66,
  end: 1.05,
  edge: [0.99, 0.9],
  edgeSwell: 0.4,
  /* The shells: where the first stands, how it wavers, how much thicker each is inward, and dimmer than the one before. */
  first: 0.9,
  lump: 0.1,
  lumpScale: 1.8,
  inward: 2,
  dimmer: 0.18,
  leanFrom: 0.35,
  bodyFloor: 0.25,
  bodyGain: 1.5,
  shellFloor: 0.2,
  shellGain: 1.4,
  /* Which of the two gases a place is of: patches, the billows themselves, and more of the second further out. */
  mixPatch: 0.7,
  mixPuff: 0.3,
  mixOut: 0.35,
  mixMiddle: 0.55,
} as const

/* A small star's ring: a soft band round a hollow filled with colder gas. */
export const RING = {
  size: [0.72, 0.9],
  haloSize: 0.68,
  squash: [0.5, 1],
  wall: [0.07, 0.2],
  lump: [0.02, 0.16],
  lumpScale: [1.2, 3],
  fill: [0.06, 0.42],
  net: [2.4, 5],
  netGain: [0.1, 0.5],
  gap: 0.3,
  gapHalf: [0.5, 1.2],
  double: 0.3,
  doubleAt: [0.52, 0.68],
  doubleTurn: [0.3, 1.2],
  halo: 0.4,
  rays: [0, 0.2],
  rayScale: [3, 9],
  shine: 0.86,
  haloTo: 1.12,
  haloShine: 0.5,
  netBulge: 0.6,
  netSharp: 4,
  netMiddle: 0.3,
  netOut: 0.7,
  fillMiddle: 0.45,
  fillOut: 0.7,
  /* What gas is left where the ring is broken. */
  leak: 0.3,
  wallOut: 0.55,
  wallIn: 1.5,
  wallPatch: { scale: 3, at: 4, floor: 0.62, gain: 0.62 },
  gasFrom: 0.75,
  doubleSquash: [0.6, 0.85],
  doubleShine: 0.85,
  doubleWall: 0.1,
  doubleWave: { scale: 4, at: 9, floor: -0.09, gain: 0.18 },
  doublePatch: { scale: 3, at: 7, floor: 0.15, gain: 1.3 },
  rayShine: 0.62,
} as const

/* An eye: an almond with a bright iris round a dark pupil, fibres between them. */
export const EYE = {
  long: [0.84, 1.02],
  tall: [0.42, 0.74],
  iris: [0.19, 0.3],
  irisWidth: [0.035, 0.07],
  irisSquash: [0.8, 1],
  wall: [0.05, 0.11],
  fibres: [5, 11],
  fibreGain: [0.25, 0.6],
  fill: [0.1, 0.32],
  pupil: [0.02, 0.24],
  cross: 0.35,
  crossTall: [0.5, 0.75],
  knots: 0.4,
  tips: 0.45,
  rays: [0, 0.12],
  rayScale: [4, 9],
  shine: 0.85,
  waves: [{ size: 0.16, scale: 2.4, at: 0 }, { size: 0.07, scale: 6, at: 3 }],
  lidWave: 1.6,
  irisWave: 3,
  crossWide: 0.8,
  crossWave: 2,
  crossWall: 1.2,
  crossShine: 0.42,
  crossFill: 0.7,
  fibreBend: 0.8,
  fibreSharp: 2.6,
  fibreOut: [1.05, 0.35],
  fillOut: 0.18,
  fillPatch: { scale: 2.2, at: 6, floor: 0.35, gain: 1.25 },
  knotsFrom: 1.2,
  knotsTo: 1.05,
  knotCells: 21,
  knotShine: 0.75,
  wallOut: 0.6,
  wallIn: 1.3,
  wallPatch: { scale: 3, at: 4, floor: 0.3, gain: 1.15 },
  irisShine: 0.92,
  irisPatch: { scale: 4, at: 1, floor: 0.1, gain: 1.35 },
  pupilPatch: { scale: 5, at: 8, floor: 0.3, gain: 1.2 },
  tipAt: 0.98,
  tipLong: 0.07,
  tipWide: 0.05,
  tipShine: 0.8,
  rayShine: 0.55,
} as const

/* Two closed bubbles blown out of a narrow waist. */
export const LOBES = {
  long: [0.86, 1.04],
  wide: [0.24, 0.52],
  uneven: [0.62, 1],
  bend: [0, 0.22],
  wall: [0.07, 0.15],
  fill: [0.1, 0.34],
  net: [2.4, 5],
  netGain: [0.15, 0.5],
  belt: 0.45,
  beltSize: [0.2, 0.34],
  second: 0.3,
  secondTurn: [0.7, 1.3],
  secondSize: [0.55, 0.75],
  rays: [0, 0.16],
  rayScale: [4, 9],
  shine: 0.85,
  waves: [{ size: 0.34, scale: 2.6, at: 0 }, { size: 0.14, scale: 6, at: 3 }],
  /* How narrow the neck is, and how far along a bubble it is over. */
  neck: 0.35,
  neckTo: 1.3,
  netAt: 0.4,
  netSharp: 4,
  netMiddle: 0.4,
  netOut: 0.6,
  fillMiddle: 0.5,
  fillOut: 0.6,
  fillPatch: { scale: 2.4, at: 6, floor: 0.4, gain: 1.2 },
  secondWide: 0.8,
  secondFill: 0.8,
  secondShine: 0.62,
  secondPatch: { scale: 3, at: 9, floor: 0.3, gain: 1.1 },
  wallOut: 0.6,
  wallIn: 1.2,
  wallPatch: { scale: 3, at: 4, floor: 0.32, gain: 1.1 },
  rayShine: 0.6,
} as const

/* Two open cones, their walls bright at the edges, running out into nothing. */
export const HOURGLASS = {
  waist: [0.08, 0.2],
  flare: [0.34, 1.25],
  power: [0.75, 2.5],
  long: [0.95, 1.13],
  uneven: [0.6, 1],
  bend: [-0.3, 0.3],
  wall: [0.05, 0.1],
  inner: 0.45,
  innerAt: [0.4, 0.62],
  fill: [0.16, 0.4],
  streaks: [5, 10],
  streakGain: [0.15, 0.45],
  belt: 0.6,
  beltSize: [0.16, 0.3],
  /* A pair of rings further out, one on each cone. */
  rings: 0.35,
  ringAt: [0.45, 0.68],
  /* Bars across the cones, like rungs. */
  rungs: 0.4,
  rungStep: [0.13, 0.24],
  rungWide: 0.022,
  rungShine: 0.7,
  rungBow: 0.12,
  rungFirst: 0.5,
  rungPatch: { scale: 4, at: 2, floor: 0.3, gain: 1.1 },
  ringShine: 0.85,
  shine: 0.88,
  waves: [{ size: 0.12, scale: 3, at: 0 }, { size: 0.06, scale: 8, at: 3 }],
  waveFrom: 0.3,
  fadeFrom: 0.45,
  streakBend: 0.6,
  streakSharp: 2.6,
  fillMiddle: 0.5,
  fillOut: 0.7,
  innerShine: 0.6,
  innerWall: 0.8,
  wallOut: 0.6,
  wallPatch: { scale: 3, at: 4, floor: 0.35, gain: 1.1 },
} as const

export const BELT = { tilt: 0.3, width: 0.045, shine: 0.95, wave: 0.12 } as const
export const KNOTS = { cells: [13, 23], from: 0.4, to: 0.9, wide: 0.3, tail: 0.38, head: 0.04, kept: 0.6 } as const
export const GRAIN = { scale: 8, floor: 0.68, gain: 0.56 } as const
