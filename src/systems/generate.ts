import { MOONS } from '../config'
import { Rng, hash32 } from '../sim/rng'
import { SYSTEM_CACHE_CAP } from './constants'
import { SNOW_X } from './moons.constants'
import { moonPeriod, planetPeriod } from './kepler'
import { MOON_MASS_SHARE, WIDE } from './rareBirth.constants'
import { variantOf } from './variety'
import type { BeltSpec, Composition, MoonSpec, PlanetSpec, SystemSpec } from './types'

const TAU = 2 * Math.PI
const SALT_SYSTEM = 0x5a17c0de
const SALT_NAME = 0x3c9d1f27
const EMPTY_CHANCE = 0.15
const COUNT_WEIGHTS = [2, 4, 8, 12, 12, 8, 4, 2]
const X_FIRST: [number, number] = [0.03, 0.25]
const X_SPACING: [number, number] = [1.4, 2.2]
const ECC: [number, number] = [0, 0.15]
const ECC_RARE: [number, number] = [0.15, 0.4]
const ECC_RARE_CHANCE = 0.05
const GIANT_CHANCE = 0.6
const GAS_GIANT_MAX_X = 3
const WET_CHANCE = 0.5
const MASS_RANGE: Record<Composition, [number, number]> = {
  rocky: [0.05, 8],
  icy: [0.1, 5],
  gasGiant: [30, 3000],
  iceGiant: [8, 30],
  subNeptune: [2, 15],
  hotJupiter: [100, 1000],
}
const HOT_PUFF = 1.3
const SUB_NEPTUNE_RADIUS = 2
const SUB_NEPTUNE_MASS_REF = 2
const SUB_NEPTUNE_EXPONENT = 0.35
const GIANT_MOONS_MAX = 6
const ROCKY_MOONS_MAX = 2
const MOON_XM: [number, number] = [0.02, 0.15]
const MOON_E_MAX = 0.05
const MOON_RADIUS: [number, number] = [0.1, 0.6]
const ASTEROID_X: [number, number] = [0.55, 0.9]
const ASTEROID_COUNT: [number, number] = [20, 45]
const ASTEROID_ORBIT_MIN_X = 1
const ASTEROID_ORBIT_MAX_X = 2
const KUIPER_FROM = 1.3
const KUIPER_TO = 2
const KUIPER_COUNT: [number, number] = [24, 48]
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI']
const LETTER_BASE = 98

const cache = new Map<number, SystemSpec>()

export function generateSystem(starSeed: number): SystemSpec {
  const key = starSeed >>> 0
  const cached = cache.get(key)
  if (cached !== undefined) {
    cache.delete(key)
    cache.set(key, cached)
    return cached
  }
  const spec = buildSystem(key)
  cache.set(key, spec)
  if (cache.size > SYSTEM_CACHE_CAP) {
    const oldest = cache.keys().next().value
    if (oldest !== undefined) {
      cache.delete(oldest)
    }
  }
  return spec
}

function buildSystem(key: number): SystemSpec {
  const rng = new Rng(hash32(key, SALT_SYSTEM))
  const designation = `LB-${String(hash32(key, SALT_NAME) % 10000).padStart(4, '0')}`
  const chain = buildPlanets(rng, key, designation)
  const belts = buildBelts(rng, chain)
  const wide = buildWide(key, designation, chain)
  return { designation, planets: wide === null ? chain : [...chain, wide], belts }
}

/* A cold giant past the chain and its comet belt, from its own stream so that both stay as they were. Whether it forms is up to the star's birth mass. */
function buildWide(key: number, designation: string, chain: readonly PlanetSpec[]): PlanetSpec | null {
  const rng = new Rng(hash32(key, WIDE.salt))
  if (rng.next() >= WIDE.chance || chain.length >= WIDE.slotsMost) {
    return null
  }
  const x = logUniform(rng, WIDE.x)
  const e = rng.range(WIDE.ecc[0], WIDE.ecc[1])
  const outer = chain.length > 0 ? chain[chain.length - 1].x : 0
  if (x * (1 - e) <= KUIPER_TO * outer) {
    return null
  }
  const omega = rng.range(0, TAU)
  const m0 = rng.range(0, TAU)
  const massEarth = logUniform(rng, WIDE.mass)
  const index = chain.length
  const name = planetName(designation, index)
  const moons: MoonSpec[] = []
  const moonCount = rng.int(0, GIANT_MOONS_MAX + 1)
  for (let k = 0; k < moonCount; k++) {
    moons.push(buildMoon(rng, name, k))
  }
  return { name, index, x, e, omega, m0, period: planetPeriod(x), composition: 'gasGiant', massEarth, radiusEarth: radiusFor('gasGiant', massEarth), wet: false, wide: true, moons }
}

function planetName(designation: string, index: number): string {
  return `${designation} ${String.fromCharCode(LETTER_BASE + index)}`
}

function buildPlanets(rng: Rng, key: number, designation: string): PlanetSpec[] {
  if (rng.next() < EMPTY_CHANCE) {
    return []
  }
  const count = pickWeighted(rng, COUNT_WEIGHTS) + 1
  const planets: PlanetSpec[] = []
  let x = 0
  for (let i = 0; i < count; i++) {
    x = i === 0 ? logUniform(rng, X_FIRST) : x * rng.range(X_SPACING[0], X_SPACING[1])
    planets.push(buildPlanet(rng, key, designation, i, x))
  }
  return planets
}

function buildPlanet(rng: Rng, key: number, designation: string, index: number, chainX: number): PlanetSpec {
  const name = planetName(designation, index)
  const rolledE = rng.next() < ECC_RARE_CHANCE ? rng.range(ECC_RARE[0], ECC_RARE[1]) : rng.range(ECC[0], ECC[1])
  const omega = rng.range(0, TAU)
  const m0 = rng.range(0, TAU)
  const plain = pickComposition(rng, chainX)
  const plainMass = logUniform(rng, MASS_RANGE[plain])
  const variant = variantOf(key, index, plain, chainX)
  const composition = variant === null ? plain : variant.composition
  const x = variant === null ? chainX : variant.x
  const e = variant === null ? rolledE : rolledE * variant.eccScale
  const massEarth = variant === null || variant.massEarth === null ? plainMass : variant.massEarth
  const radiusEarth = radiusFor(composition, massEarth)
  const wetRoll = rng.next() < WET_CHANCE
  const wet = wetRoll && (composition === 'rocky' || composition === 'icy')
  const plainGiant = plain === 'gasGiant' || plain === 'iceGiant'
  const moonCount = plainGiant ? rng.int(0, GIANT_MOONS_MAX + 1) : rng.int(0, ROCKY_MOONS_MAX + 1)
  const moons: MoonSpec[] = []
  for (let k = 0; k < moonCount; k++) {
    moons.push(buildMoon(rng, name, k))
  }
  const radiusMost = moonRadiusMost(massEarth, x)
  for (const moon of moons) {
    moon.radiusEarth = Math.min(moon.radiusEarth, radiusMost)
  }
  return {
    name,
    index,
    x,
    e,
    omega,
    m0,
    period: planetPeriod(x),
    composition,
    massEarth,
    radiusEarth,
    wet,
    moons: composition === 'hotJupiter' ? [] : moons,
  }
}

/* The widest a moon may be and still hold no more than its share of the planet's mass, at the density its side of the snow line gives it. */
function moonRadiusMost(massEarth: number, x: number): number {
  return Math.cbrt((MOON_MASS_SHARE * massEarth) / (x >= SNOW_X ? MOONS.icyDensity : MOONS.rockyDensity))
}

function buildMoon(rng: Rng, planetName: string, k: number): MoonSpec {
  const xm = rng.range(MOON_XM[0], MOON_XM[1])
  const e = rng.range(0, MOON_E_MAX)
  const omega = rng.range(0, TAU)
  const m0 = rng.range(0, TAU)
  const radiusEarth = rng.range(MOON_RADIUS[0], MOON_RADIUS[1])
  return {
    name: `${planetName} ${ROMAN[k]}`,
    xm,
    e,
    omega,
    m0,
    period: moonPeriod(xm),
    radiusEarth,
  }
}

function buildBelts(rng: Rng, planets: readonly PlanetSpec[]): BeltSpec[] {
  const belts: BeltSpec[] = []
  const hasGiantInBeltOrbit = planets.some(
    (p) => p.composition === 'gasGiant' && p.x >= ASTEROID_ORBIT_MIN_X && p.x < ASTEROID_ORBIT_MAX_X,
  )
  if (hasGiantInBeltOrbit) {
    belts.push({
      kind: 'asteroid',
      x0: ASTEROID_X[0],
      x1: ASTEROID_X[1],
      count: rng.int(ASTEROID_COUNT[0], ASTEROID_COUNT[1] + 1),
    })
  }
  const outer = planets.length > 0 ? planets[planets.length - 1].x : 0
  if (outer > 0) {
    belts.push({
      kind: 'kuiper',
      x0: KUIPER_FROM * outer,
      x1: KUIPER_TO * outer,
      count: rng.int(KUIPER_COUNT[0], KUIPER_COUNT[1] + 1),
    })
  }
  return belts
}

function pickComposition(rng: Rng, x: number): Composition {
  if (x < 1) {
    return 'rocky'
  }
  if (rng.next() >= GIANT_CHANCE) {
    return 'icy'
  }
  return x < GAS_GIANT_MAX_X ? 'gasGiant' : 'iceGiant'
}

/* One law for every giant: Neptune's 3.9 Earth radii at 17 Earth masses, growing with the square root of mass (so a 30-Earth-mass gas giant meets the ice giant at 5.2) until it flattens at Jupiter's 11 Earth radii. A hot Jupiter is puffed up by its star's heat to 1.3 times that. */
function radiusFor(composition: Composition, massEarth: number): number {
  const growth = 3.9 * Math.sqrt(massEarth / 17)
  const plateau = 11 * Math.pow(massEarth / 318, 0.05)
  if (composition === 'gasGiant') {
    return Math.min(growth, plateau)
  }
  if (composition === 'hotJupiter') {
    return HOT_PUFF * Math.min(growth, plateau)
  }
  if (composition === 'iceGiant') {
    return growth
  }
  if (composition === 'subNeptune') {
    return SUB_NEPTUNE_RADIUS * Math.pow(massEarth / SUB_NEPTUNE_MASS_REF, SUB_NEPTUNE_EXPONENT)
  }
  return Math.pow(massEarth, 0.27)
}

function logUniform(rng: Rng, range: [number, number]): number {
  return Math.exp(rng.range(Math.log(range[0]), Math.log(range[1])))
}

function pickWeighted(rng: Rng, weights: readonly number[]): number {
  const total = weights.reduce((sum, w) => sum + w, 0)
  let roll = rng.next() * total
  for (let i = 0; i < weights.length; i++) {
    roll -= weights[i]
    if (roll < 0) {
      return i
    }
  }
  return weights.length - 1
}
