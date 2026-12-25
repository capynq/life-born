import { C, PALETTE_RGB, PALETTE_SIZE, RAMP } from '../render/palette'
import { METAL_POOR_Z, METAL_RICH_Z, PRISTINE_Z } from '../systems/metallicity'
import { BIOME, BIOME_SHADE_BASE, CELL_NIGHT, CELL_RAMP_FLAT, CIV_SHADE_BASE, RIVER_SHADE, SHADE_COUNT } from './biomes'
import type { CivLook } from './civLook'
import { TERRAIN } from './terrain'

/* What a planet's colours depend on beyond its class: the host's metals (Z over solar; negative when unknown), the host's age in game seconds, and the host's colour tone (0 to 1, as `starTone`). The host's luminosity, when known, tells whether tides have locked the world's spin. `life` is the rung the world's life has reached (0 for none; absent in labs and tests, which paint ungated). `civ` is the civilisation on the world, if any (LB-9 C6). */
export interface PlanetLook {
  metals: number
  age: number
  tone: number
  lum?: number
  life?: number
  /* The cell of the world's map from which its life spreads, when it was brought there and is not all over the world yet. */
  sown?: number
  civ?: CivLook
}

export const SUN_TONE = 0.55
export const NEUTRAL_LOOK: PlanetLook = { metals: 1, age: 1000, tone: SUN_TONE }

export const HEAT_START_K = 350
export const HEAT_FULL_K = 900
export const HEAT_STEPS = 4
const YOUNG_AGE = 360
const OLD_AGE = 1440
const TONE_STEPS = 12
const STAR_TINT_PULL = 0.5
const MASS_SMALL = 0.3
const MASS_BIG = 3
const COLD_K = 220
const HEAT_DARKEN = 0.55
const HEAT_AMOUNT = 0.8
const GIANT_AMOUNT = 0.55
const HAZE_AMOUNT = 1
const HAZE_FLATTEN = 0.6
const UNDER_ICE_AMOUNT = 1
const GIANT_HEAT_SCALE = 0.55
const FAMILIES = 5
/* Light sources and the loud magentas are never what a recoloured surface snaps to. */
export const SKIPPED = new Set<number>([C.starDeepRed, C.starRed, C.starOrange, C.starYellow, C.starPale, C.starWhiteBlue, C.starBlue, C.plum, C.violet, C.orchid, C.lava, C.lavaBright])

type Rgb = readonly [number, number, number]

export interface Tint {
  rgb: Rgb
  amount: number
}

export interface RampLook {
  ramp: Uint8Array
  night: Uint8Array
  heat: number
}

const RUST: Rgb = [0xb0, 0x50, 0x4a]
const GREY: Rgb = [0x8a, 0x7f, 0x72]
const DARK_GREY: Rgb = [0x5e, 0x56, 0x50]
const BASALT: Rgb = [0x3a, 0x3a, 0x44]
const DUST: Rgb = [0xc9, 0xc0, 0xa8]
const SLATE: Rgb = [0x8a, 0x8a, 0x90]
const DENSE: Rgb = [0x6a, 0x60, 0x70]
const FROST: Rgb = [0x5a, 0x68, 0x88]
const SCORCH: Rgb = [0x5e, 0x1c, 0x16]
const HAZE: Rgb = [0x8b, 0x9b, 0xb4]
const UNDER_ICE: Rgb = [0x2e, 0x5a, 0x9a]

const GAS_FAMILIES: readonly (Rgb | null)[] = [null, [0xb0, 0x50, 0x4a], [0xe8, 0xd4, 0x9a], [0x6a, 0x7f, 0x9c], [0x9b, 0x7a, 0x43]]
const ICE_FAMILIES: readonly (Rgb | null)[] = [null, [0x2e, 0x5a, 0x7a], [0x4a, 0x4a, 0x9c], [0x9f, 0xe0, 0xe6], [0x6e, 0x8a, 0x6a]]

const ROCK_WEIGHT = new Float32Array(SHADE_COUNT)
const GAS_WEIGHT = new Float32Array(SHADE_COUNT)
const ICE_WEIGHT = new Float32Array(SHADE_COUNT)
const HEAT_WEIGHT = new Float32Array(SHADE_COUNT).fill(1)

for (const [code, w] of [
  [TERRAIN.beach, 0.4],
  [TERRAIN.highland, 0.8],
  [TERRAIN.mountain, 0.7],
  [TERRAIN.crust, 1],
  [TERRAIN.dune, 1],
  [TERRAIN.basin, 1],
  [TERRAIN.tundra, 0.5],
  [TERRAIN.regolith, 1],
  [TERRAIN.scar, 1],
  [TERRAIN.ejecta, 1],
  [TERRAIN.ice, 0.45],
] as const) {
  ROCK_WEIGHT[code] = w
}
for (const [biome, w] of [
  [BIOME.hotDesert, 1],
  [BIOME.shrubland, 0.6],
  [BIOME.savanna, 0.5],
  [BIOME.alpine, 0.8],
  [BIOME.saltFlat, 0.6],
  [BIOME.tundra, 0.5],
  [BIOME.beach, 0.4],
  [BIOME.bareRock, 1],
  [BIOME.iceSheet, 0.45],
  [BIOME.seaIce, 0.35],
] as const) {
  ROCK_WEIGHT[BIOME_SHADE_BASE + biome] = w
}
for (const code of [TERRAIN.gasDark, TERRAIN.gasMid, TERRAIN.gasLight, TERRAIN.gasStorm, TERRAIN.gasDeep, TERRAIN.gasPale, TERRAIN.deckLight, TERRAIN.deckDark]) {
  GAS_WEIGHT[code] = 1
}
for (const code of [TERRAIN.iceDark, TERRAIN.iceMid, TERRAIN.iceLight, TERRAIN.iceStorm]) {
  ICE_WEIGHT[code] = 1
}
for (const code of [TERRAIN.deepWater, TERRAIN.shallowWater, TERRAIN.lava, RIVER_SHADE, BIOME_SHADE_BASE + BIOME.ocean, BIOME_SHADE_BASE + BIOME.lake]) {
  HEAT_WEIGHT[code] = 0
}
for (let shade = CIV_SHADE_BASE; shade < SHADE_COUNT; shade++) {
  HEAT_WEIGHT[shade] = 0
}

function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x
}

export function heatOf(tempK: number): number {
  return clamp01((tempK - HEAT_START_K) / (HEAT_FULL_K - HEAT_START_K))
}

export function heatStepOf(tempK: number): number {
  return Math.round(heatOf(tempK) * HEAT_STEPS)
}

export function ageTierOf(age: number): number {
  return age < YOUNG_AGE ? 0 : age < OLD_AGE ? 1 : 2
}

export function metalTierOf(z: number): number {
  return z < 0 ? 2 : z < PRISTINE_Z ? 0 : z < METAL_POOR_Z ? 1 : z < METAL_RICH_Z ? 2 : 3
}

export function massTierOf(massEarth: number): number {
  return massEarth < MASS_SMALL ? 0 : massEarth > MASS_BIG ? 2 : 1
}

export function toneBucketOf(tone: number): number {
  return Math.round(clamp01(tone) * TONE_STEPS)
}

export function giantFamilyOf(name: string): number {
  let h = 2166136261
  for (let i = 0; i < name.length; i++) {
    h = Math.imul(h ^ name.charCodeAt(i), 16777619)
  }
  return (h >>> 0) % FAMILIES
}

/* The land tint of a rocky world: its host's metals redden or grey it, age darkens young crust and dusts old, small bodies grey out, heavy ones go deep and cold ones go blue-grey. */
export function rockTintOf(metals: number, age: number, massEarth: number, tempK: number): Tint | null {
  const parts: [Rgb, number][] = []
  const metal = metalTierOf(metals)
  if (metal === 3) {
    parts.push([RUST, 0.55])
  } else if (metal === 1) {
    parts.push([GREY, 0.4])
  } else if (metal === 0) {
    parts.push([DARK_GREY, 0.5])
  }
  const aged = ageTierOf(age)
  if (aged === 0) {
    parts.push([BASALT, 0.25])
  } else if (aged === 2) {
    parts.push([DUST, 0.25])
  }
  const mass = massTierOf(massEarth)
  if (mass === 0) {
    parts.push([SLATE, 0.25])
  } else if (mass === 2) {
    parts.push([DENSE, 0.25])
  }
  if (tempK < COLD_K) {
    parts.push([FROST, 0.3])
  }
  if (parts.length === 0) {
    return null
  }
  let w = 0
  let r = 0
  let g = 0
  let b = 0
  for (const [rgb, weight] of parts) {
    w += weight
    r += rgb[0] * weight
    g += rgb[1] * weight
    b += rgb[2] * weight
  }
  return { rgb: [r / w, g / w, b / w], amount: Math.min(0.7, w) }
}

export function starGainOf(tone: number): Rgb | null {
  const bucket = toneBucketOf(tone)
  if (bucket === toneBucketOf(SUN_TONE)) {
    return null
  }
  const here = starRgb(bucket / TONE_STEPS)
  const sun = starRgb(SUN_TONE)
  const gain = [0, 1, 2].map((k) => 1 + STAR_TINT_PULL * (here[k] / sun[k] - 1))
  const peak = Math.max(gain[0], gain[1], gain[2])
  return [gain[0] / peak, gain[1] / peak, gain[2] / peak]
}

function starRgb(tone: number): Rgb {
  const x = clamp01(tone) * (RAMP.star.length - 1)
  const lo = Math.min(RAMP.star.length - 2, Math.floor(x))
  const f = x - lo
  const a = RAMP.star[lo] * 3
  const b = RAMP.star[lo + 1] * 3
  return [PALETTE_RGB[a] + (PALETTE_RGB[b] - PALETTE_RGB[a]) * f, PALETTE_RGB[a + 1] + (PALETTE_RGB[b + 1] - PALETTE_RGB[a + 1]) * f, PALETTE_RGB[a + 2] + (PALETTE_RGB[b + 2] - PALETTE_RGB[a + 2]) * f]
}

function luma(r: number, g: number, b: number): number {
  return 0.3 * r + 0.59 * g + 0.11 * b
}

function nearestPlanetColour(r: number, g: number, b: number): number {
  let best = 0
  let bestD = Infinity
  for (let c = 2; c < PALETTE_SIZE; c++) {
    if (SKIPPED.has(c)) {
      continue
    }
    const dr = PALETTE_RGB[c * 3] - r
    const dg = PALETTE_RGB[c * 3 + 1] - g
    const db = PALETTE_RGB[c * 3 + 2] - b
    const d = dr * dr + dg * dg + db * db
    if (d < bestD) {
      bestD = d
      best = c
    }
  }
  return best
}

/* A hazy world loses the contrast between its bands: each colour is pulled toward the haze before it snaps to the palette. */
function flattened(colour: number, toward: Rgb, amount: number): number {
  const mix = (k: number): number => PALETTE_RGB[colour * 3 + k] * (1 - amount) + toward[k] * amount
  return nearestPlanetColour(mix(0), mix(1), mix(2))
}

export function recolour(colour: number, tint: Tint, weight: number, darken: number, gain: Rgb | null): number {
  let r = PALETTE_RGB[colour * 3]
  let g = PALETTE_RGB[colour * 3 + 1]
  let b = PALETTE_RGB[colour * 3 + 2]
  const a = tint.amount * weight
  if (a > 0) {
    const scale = luma(r, g, b) / Math.max(1, luma(tint.rgb[0], tint.rgb[1], tint.rgb[2]))
    const k = 1 - darken * weight
    r = (r * (1 - a) + tint.rgb[0] * scale * a) * k
    g = (g * (1 - a) + tint.rgb[1] * scale * a) * k
    b = (b * (1 - a) + tint.rgb[2] * scale * a) * k
  }
  if (gain !== null) {
    r *= gain[0]
    g *= gain[1]
    b *= gain[2]
  }
  return nearestPlanetColour(r, g, b)
}

/* How a hot world's ground reddens and darkens, by its heat (0 to 1). */
export function scorchOf(heat: number): Tint {
  return { rgb: SCORCH, amount: HEAT_AMOUNT * heat }
}

export function scorchDarken(heat: number): number {
  return HEAT_DARKEN * heat
}

const ramps = new Map<string, RampLook | null>()

export interface RampInputs {
  gas: boolean
  ice: boolean
  hazy?: boolean
  underIce?: boolean
  family: number
  massEarth: number
  tempK: number
  look: PlanetLook
}

export function lookKeyOf(i: RampInputs): string {
  const l = i.look
  return `${i.gas ? 'g' : i.ice ? 'i' : 'r'}${i.hazy === true ? 'h' : ''}${i.underIce === true ? 'u' : ''}${i.family}|${massTierOf(i.massEarth)}|${metalTierOf(l.metals)}|${ageTierOf(l.age)}|${toneBucketOf(l.tone)}|${heatStepOf(i.tempK)}|${i.tempK < COLD_K ? 1 : 0}`
}

/* The ramps a planet is painted with: the shared flat ramp recoloured per shade by its look, or null when nothing differs from the shared ramp. Cached per quantised look. */
export function rampLookFor(i: RampInputs): RampLook | null {
  const key = lookKeyOf(i)
  const hit = ramps.get(key)
  if (hit !== undefined) {
    return hit
  }
  const built = buildRamp(i)
  ramps.set(key, built)
  return built
}

function buildRamp(i: RampInputs): RampLook | null {
  const heat = heatStepOf(i.tempK) / HEAT_STEPS
  const gain = starGainOf(i.look.tone)
  const rock = i.gas || i.ice ? null : i.underIce === true ? { rgb: UNDER_ICE, amount: UNDER_ICE_AMOUNT } : rockTintOf(i.look.metals, i.look.age, i.massEarth, i.tempK)
  const giantRgb = i.gas ? GAS_FAMILIES[i.family % FAMILIES] : i.ice ? ICE_FAMILIES[i.family % FAMILIES] : null
  const giant: Tint | null = i.hazy === true ? { rgb: HAZE, amount: HAZE_AMOUNT } : giantRgb === null ? null : { rgb: giantRgb, amount: GIANT_AMOUNT }
  if (rock === null && giant === null && heat === 0 && gain === null) {
    return null
  }
  const hot = scorchOf(heat * (i.gas || i.ice ? GIANT_HEAT_SCALE : 1))
  const ramp = Uint8Array.from(CELL_RAMP_FLAT)
  const night = Uint8Array.from(CELL_NIGHT)
  for (let shade = 0; shade < SHADE_COUNT; shade++) {
    const kind = i.gas ? GAS_WEIGHT[shade] : i.ice ? ICE_WEIGHT[shade] : ROCK_WEIGHT[shade]
    const heatW = heat > 0 && HEAT_WEIGHT[shade] > 0 ? 1 : 0
    const tint = i.gas || i.ice ? giant : rock
    for (let k = 0; k < 4; k++) {
      let colour = CELL_RAMP_FLAT[shade * 4 + k]
      if (tint !== null && kind > 0) {
        colour = recolour(colour, tint, kind, 0, null)
        if (i.hazy === true) {
          colour = flattened(colour, HAZE, HAZE_FLATTEN)
        }
      }
      if (heatW > 0) {
        colour = recolour(colour, hot, 1, scorchDarken(heat), null)
      }
      if (gain !== null && shade !== TERRAIN.lava && shade < CIV_SHADE_BASE) {
        colour = recolour(colour, { rgb: [0, 0, 0], amount: 0 }, 0, 0, gain)
      }
      ramp[shade * 4 + k] = colour
    }
    if (heatW > 0 && heat >= 0.5) {
      night[shade] = C.crust
    }
  }
  return { ramp, night, heat }
}
