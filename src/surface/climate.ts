import { AU_PER_X } from '../systems/constants'
import { lockOf } from '../systems/classify'
import type { PlanetClass, PlanetSpec } from '../systems/types'
import { BIOME, biomeShade, type BiomeCode } from './biomes'
import { hydrologySlices } from './hydrology'
import { gateClimate, lifeGateOf } from './lifeGate'
import { paintedClimate } from './paint'
import { giantFamilyOf, lookKeyOf, NEUTRAL_LOOK, rampLookFor, type PlanetLook, type RampInputs } from './look'
import { TERRAIN } from './terrain'
import { whole, type Slices } from './slices'
import { axialTiltRad, MAX_AXIAL_TILT, seasonBucket, seasonOfBucket } from './season'
import type { Climate, Surface } from './types'

const CACHE_LIMIT = 64
const GREENHOUSE_WET_K = 15
const GREENHOUSE_THICK_K = 6
const GREENHOUSE_THICK_MAX_K = 10
const INSOLATION_SPAN_K = 75
const OCEAN_HEAT_SHARE = 0.7
const ARID_START_K = 300
const ARID_RANGE_K = 55
const ARID_FLOOR = 0.3
const PRECIP_BASE = 0.12
const PRECIP_MOISTURE = 1.6
const LAPSE_K = 35
const SEASON_SPAN_K = 25
const ICE_K = 252
const ICE_MELT_K = 300
const SEA_ICE_K = 271
const LIQUID_K = 273
const POLAR_K = 268
const TEMPERATE_K = 280
const WARM_K = 300
const EVAP_FLOOR_K = 255
const EVAP_RANGE_K = 40
const EVAP_MIX = 0.35
const DRY_BUDGET = 0.4
const DESERT_BUDGET = 0.2
const UPLIFT_SCALE = 0.12
const UPLIFT_RAIN = 0.25
const TRADE_DEG = 30
const MID_DEG = 62
const ALPINE_REL = 0.93
const WETLAND_REL = 0.2
const SHRUB_PRECIP = 0.09
const GRASS_PRECIP = 0.22
const FOREST_PRECIP = 0.38
const SAVANNA_PRECIP = 0.25
const RAIN_PRECIP = 0.5
const LAKE_PRECIP = 0.15
/* A hollow deeper than this can hold a lake. */
export const LAKE_EPS = 0.006
const PLAYA_EPS = 0.12
const RIVER_MIN = 2
const CACHE_STEP_K = 5
const ROWS_A_SLICE = 24
const CELLS_A_SLICE = 2048
const LOCK_SPAN_K = 45
const LOCK_SMALL_SPAN_K = 45
const LOCK_ZONAL_SHARE = 0.4

const BAND: readonly (readonly [number, number])[] = [
  [0, 1],
  [12, 0.92],
  [30, 0.22],
  [45, 0.45],
  [58, 0.7],
  [72, 0.45],
  [90, 0.18],
]

const REPRESENTATIVE_K: Record<PlanetClass, number> = {
  temperate: 278,
  ocean: 282,
  desert: 330,
  frozen: 190,
  lava: 1100,
  'super-earth': 278,
  'gas-giant': 110,
  'ice-giant': 60,
  barren: 250,
  greenhouse: 740,
  'sub-neptune': 120,
  'hot-jupiter': 1400,
  'icy-ocean': 150,
}

const cache = new Map<string, Climate>()

export function representativeTempK(cls: PlanetClass): number {
  return REPRESENTATIVE_K[cls]
}

export function generateClimate(
  surface: Surface,
  planet: PlanetSpec,
  tempK: number,
  season = 0,
  axialTilt: number = axialTiltRad(surface.seed),
  look: PlanetLook = NEUTRAL_LOOK,
): Climate {
  return whole(climateSlices(surface, planet, tempK, season, axialTilt, look))
}

/* generateClimate in slices: the same climate, from the same cache and into it. */
export function* climateSlices(surface: Surface, planet: PlanetSpec, tempK: number, season = 0, axialTilt: number = axialTiltRad(surface.seed), look: PlanetLook = NEUTRAL_LOOK): Slices<Climate> {
  const bucket = Math.round(tempK / CACHE_STEP_K)
  const phase = seasonBucket(season)
  const tiltKey = Math.round((axialTilt * 1000) / MAX_AXIAL_TILT)
  const locked = look.lum !== undefined && lockOf(planet, planet.x * AU_PER_X, look.lum) === 'locked'
  const key = `${surface.seed}|${surface.cls}|${planet.wet ? 1 : 0}|${Math.round(planet.massEarth * 4)}|${bucket}|${phase}|${tiltKey}|${locked ? 1 : 0}`
  let base = cache.get(key)
  if (base !== undefined) {
    cache.delete(key)
    cache.set(key, base)
  } else {
    base =
      surface.cls === 'lava' ||
      surface.cls === 'barren' ||
      surface.cls === 'gas-giant' ||
      surface.cls === 'ice-giant' ||
      surface.cls === 'greenhouse'
        ? trivialClimate(surface, bucket * CACHE_STEP_K)
        : yield* computeSlices(surface, planet, bucket * CACHE_STEP_K, seasonOfBucket(phase), axialTilt, locked)
    cache.set(key, base)
    if (cache.size > CACHE_LIMIT) {
      const oldest = cache.keys().next().value
      if (oldest !== undefined) {
        cache.delete(oldest)
      }
    }
  }
  return withLook(paintedClimate(gateClimate(base, surface, lifeGateOf(look.life)), surface, look), rampInputsOf(surface, planet, bucket * CACHE_STEP_K, look))
}

/* A world's climate in the mean of a year, at the usual warmth of its kind: it follows from the ground alone, so no season and no slow warming moves it. */
export function* usualClimateSlices(surface: Surface): Slices<Climate> {
  return yield* computeSlices(surface, { wet: surface.waterFraction > 0, massEarth: 1, composition: 'rocky' }, representativeTempK(surface.kind ?? surface.cls), 0, 0, false)
}

export function rampInputsOf(surface: Surface, planet: PlanetSpec, tempK: number, look: PlanetLook): RampInputs {
  const deck = surface.cls === 'greenhouse'
  const kind = surface.kind ?? surface.cls
  return {
    gas: surface.cls === 'gas-giant' || deck,
    ice: surface.cls === 'ice-giant',
    hazy: kind === 'sub-neptune',
    underIce: kind === 'icy-ocean',
    family: deck ? 0 : giantFamilyOf(planet.name),
    massEarth: planet.massEarth,
    tempK,
    look,
  }
}

const looks = new WeakMap<Climate, Map<string, Climate>>()

/* The climate with the planet's look (heat, metals, age, mass, starlight) painted into its own ramps; the arrays are shared with the base climate. Cached per base climate and quantised look. */
export function withLook(base: Climate, inputs: RampInputs): Climate {
  const ramp = rampLookFor(inputs)
  if (ramp === null) {
    return base
  }
  const key = lookKeyOf(inputs)
  let mine = looks.get(base)
  if (mine === undefined) {
    mine = new Map()
    looks.set(base, mine)
  }
  let hit = mine.get(key)
  if (hit === undefined) {
    hit = { ...base, ramp: ramp.ramp, night: ramp.night, heat: ramp.heat, tint: inputs }
    mine.set(key, hit)
  }
  return hit
}

export function moonClimate(surface: Surface, tempK: number, inputs: RampInputs): Climate {
  const base = { ...trivialClimate(surface, tempK), airless: true }
  return withLook(base, inputs)
}

export function clearClimateCache(): void {
  cache.clear()
}

function clamp(x: number, lo: number, hi: number): number {
  return x < lo ? lo : x > hi ? hi : x
}

function bandAt(deg: number): number {
  for (let k = 1; k < BAND.length; k++) {
    const [d1, v1] = BAND[k]
    if (deg <= d1) {
      const [d0, v0] = BAND[k - 1]
      return v0 + ((v1 - v0) * (deg - d0)) / (d1 - d0)
    }
  }
  return BAND[BAND.length - 1][1]
}

function trivialClimate(surface: Surface, tempK: number): Climate {
  const n = surface.cols * surface.rows
  return {
    temp: new Float32Array(n).fill(tempK),
    precip: new Float32Array(n),
    biome: new Uint8Array(n).fill(BIOME.alpine),
    river: new Uint8Array(n),
    lake: new Uint8Array(n),
    shade: Uint8Array.from(surface.terrain),
    filled: new Float32Array(n),
    downstream: new Int32Array(n).fill(-1),
    liquidFraction: 0,
    iceFraction: 0,
  }
}

/* Water ice needs water: a wet or icy world. A dry rock stays bare under frost, and nothing is ice above the melting point, so a hot icy world shows its rock. */
function landBiome(code: number, t: number, p: number, rel: number, river: number, playa: number, iceOk: boolean): BiomeCode {
  const ice = iceOk ? BIOME.iceSheet : BIOME.bareRock
  const peak = iceOk ? BIOME.alpine : BIOME.bareRock
  if (code === TERRAIN.ice) {
    return t < ICE_MELT_K ? ice : BIOME.bareRock
  }
  if (rel > ALPINE_REL) {
    return t >= WARM_K ? BIOME.hotDesert : peak
  }
  if (code === TERRAIN.mountain && t < TEMPERATE_K) {
    return peak
  }
  if (code === TERRAIN.mountain && t >= TEMPERATE_K && p < SHRUB_PRECIP) {
    return BIOME.hotDesert
  }
  if (code === TERRAIN.snow && t < POLAR_K) {
    return ice
  }
  if (t < ICE_K) {
    return ice
  }
  if (playa === 1 && p < LAKE_PRECIP && t >= LIQUID_K) {
    return BIOME.saltFlat
  }
  if (code === TERRAIN.beach && t >= POLAR_K) {
    return BIOME.beach
  }
  if (code === TERRAIN.dune && t >= POLAR_K) {
    return BIOME.hotDesert
  }
  if (t < POLAR_K) {
    return p < 0.08 ? peak : BIOME.tundra
  }
  if (rel < WETLAND_REL && ((river >= 2 && p > 0.2) || (p > 0.7 && rel < 0.06))) {
    return BIOME.wetland
  }
  if (river >= 1 && p < SHRUB_PRECIP) {
    return BIOME.grassland
  }
  if (t < TEMPERATE_K) {
    return p > 0.3 ? BIOME.taiga : p > 0.12 ? BIOME.tundra : peak
  }
  if (t < WARM_K) {
    return p > FOREST_PRECIP
      ? BIOME.temperateForest
      : p > GRASS_PRECIP
        ? BIOME.grassland
        : p > SHRUB_PRECIP
          ? BIOME.shrubland
          : BIOME.hotDesert
  }
  return p > RAIN_PRECIP
    ? BIOME.rainforest
    : p > SAVANNA_PRECIP
      ? BIOME.savanna
      : p > SHRUB_PRECIP
        ? BIOME.shrubland
        : BIOME.hotDesert
}

function* computeSlices(surface: Surface, planet: Pick<PlanetSpec, 'wet' | 'massEarth' | 'composition'>, tempK: number, season: number, axialTilt: number, locked: boolean): Slices<Climate> {
  const { cols, rows, height, terrain, seaLevel } = surface
  const n = cols * rows
  const cls = surface.cls
  const budget = cls === 'desert' ? DESERT_BUDGET : planet.wet ? 1 : DRY_BUDGET
  const iceOk = planet.wet || planet.composition === 'icy' || cls === 'frozen'
  const greenhouse =
    (planet.wet ? GREENHOUSE_WET_K : 0) +
    clamp((planet.massEarth - 1) * GREENHOUSE_THICK_K, 0, GREENHOUSE_THICK_MAX_K)
  const meanK = tempK + greenhouse

  let maxH = seaLevel
  for (let i = 0; i < n; i++) {
    if (height[i] > maxH) {
      maxH = height[i]
    }
  }
  const landRange = Math.max(1e-6, maxH - seaLevel)

  const sea = new Uint8Array(n)
  const rel = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const code = terrain[i]
    if (code === TERRAIN.deepWater || code === TERRAIN.shallowWater) {
      sea[i] = 1
    } else {
      rel[i] = clamp((height[i] - seaLevel) / landRange, 0, 1)
    }
  }

  const latDeg = new Float64Array(rows)
  const insol = new Float64Array(rows)
  const wind = new Int8Array(rows)
  const band = new Float64Array(rows)
  let weightSum = 0
  let insolSum = 0
  for (let row = 0; row < rows; row++) {
    const lat = Math.abs(Math.PI / 2 - ((row + 0.5) * Math.PI) / rows)
    const w = Math.cos(lat)
    insol[row] = Math.pow(w, 0.25)
    weightSum += w
    insolSum += w * insol[row]
    latDeg[row] = (lat * 180) / Math.PI
  }
  const insolMean = insolSum / weightSum
  for (let row = 0; row < rows; row++) {
    band[row] = bandAt(latDeg[row])
    wind[row] = latDeg[row] < TRADE_DEG || latDeg[row] >= MID_DEG ? -1 : 1
  }

  yield
  const temp = new Float32Array(n)
  const seasonAmp = SEASON_SPAN_K * (axialTilt / MAX_AXIAL_TILT) * Math.sin(2 * Math.PI * season)
  const lockSpan = locked ? LOCK_SPAN_K + LOCK_SMALL_SPAN_K * clamp(1 - planet.massEarth, 0, 1) : 0
  for (let row = 0; row < rows; row++) {
    const zonal = INSOLATION_SPAN_K * (insol[row] - insolMean) * (locked ? LOCK_ZONAL_SHARE : 1)
    const lat = Math.PI / 2 - ((row + 0.5) * Math.PI) / rows
    const seasonal = seasonAmp * Math.sin(lat)
    const cosLat = Math.cos(lat)
    for (let col = 0; col < cols; col++) {
      const i = row * cols + col
      const faced = locked ? lockSpan * cosLat * Math.cos(-Math.PI + ((col + 0.5) * 2 * Math.PI) / cols) : 0
      if (sea[i] === 1) {
        temp[i] = meanK + OCEAN_HEAT_SHARE * zonal + seasonal + faced
      } else {
        temp[i] = meanK + zonal - LAPSE_K * rel[i] + seasonal + faced
      }
    }
  }

  yield
  const precip = new Float32Array(n)
  for (let row = 0; row < rows; row++) {
    const dir = wind[row]
    let moisture = 0
    for (let s = 0; s < 2 * cols; s++) {
      const step = s % cols
      const col = dir > 0 ? step : cols - 1 - step
      const i = row * cols + col
      const prevCol = dir > 0 ? (col + cols - 1) % cols : (col + 1) % cols
      const second = s >= cols
      if (sea[i] === 1) {
        const evap = budget * clamp((temp[i] - EVAP_FLOOR_K) / EVAP_RANGE_K, 0, 1)
        moisture += (evap - moisture) * EVAP_MIX
        if (second) {
          precip[i] = band[row] * (0.4 + 0.6 * evap)
        }
      } else {
        const up = clamp((height[i] - height[row * cols + prevCol]) / UPLIFT_SCALE, 0, 1)
        if (second) {
          const arid = clamp(1 - (meanK - ARID_START_K) / ARID_RANGE_K, ARID_FLOOR, 1)
          precip[i] = clamp(band[row] * (PRECIP_BASE + PRECIP_MOISTURE * moisture) * arid + UPLIFT_RAIN * up * moisture, 0, 1)
        }
        const rainout = clamp(0.015 + 0.45 * up + 0.12 * rel[i], 0, 0.9)
        moisture *= 1 - rainout
      }
    }
    if (row % ROWS_A_SLICE === ROWS_A_SLICE - 1) {
      yield
    }
  }

  const riverOk = new Uint8Array(n)
  const lakeOk = new Uint8Array(n)
  const riverAllowed = cls !== 'frozen' ? 1 : 0
  for (let i = 0; i < n; i++) {
    riverOk[i] = riverAllowed
    lakeOk[i] = riverAllowed === 1 && temp[i] >= LIQUID_K ? 1 : 0
  }
  const hydro = yield* hydrologySlices(height, cols, rows, sea, precip, riverOk, lakeOk, {
    eps: LAKE_EPS,
    playaEps: PLAYA_EPS,
    riverMin: RIVER_MIN / (budget * budget),
    lakeMinPrecip: LAKE_PRECIP,
  })

  yield
  const biome = new Uint8Array(n)
  const shade = new Uint8Array(n)
  let ice = 0
  let liquidCount = 0
  for (let i = 0; i < n; i++) {
    const t = temp[i]
    const p = precip[i]
    let b: BiomeCode
    if (sea[i] === 1) {
      b = t < SEA_ICE_K ? BIOME.seaIce : BIOME.ocean
    } else if (hydro.lake[i] === 1) {
      b = BIOME.lake
    } else {
      b = landBiome(terrain[i], t, p, rel[i], hydro.river[i], hydro.playa[i], iceOk)
    }
    biome[i] = b
    shade[i] = b === BIOME.ocean ? terrain[i] : biomeShade(b)
    if (b === BIOME.iceSheet || b === BIOME.seaIce) {
      ice++
    }
    if (b === BIOME.ocean || b === BIOME.lake) {
      liquidCount++
    }
    if (i % CELLS_A_SLICE === CELLS_A_SLICE - 1) {
      yield
    }
  }

  return {
    temp,
    precip,
    biome,
    river: hydro.river,
    lake: hydro.lake,
    shade,
    filled: hydro.filled,
    downstream: hydro.downstream,
    liquidFraction: liquidCount / n,
    iceFraction: ice / n,
  }
}
