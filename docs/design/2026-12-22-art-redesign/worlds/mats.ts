import { C, PALETTE_RGB, PALETTE_SIZE } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/render/palette'
import { BIOME, BIOME_SHADE_BASE, LIFE_SHADE, RIVER_SHADE, CIV_SHADE_BASE, CIV_SHADE_RUIN } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/surface/biomes'
import { TERRAIN } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/surface/terrain'
import { rockTintOf, starGainOf, type PlanetLook } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/surface/look'

/* A material: six palette steps from deep shade to full light, a night colour, how much relief shows, and whether it is water. */
export interface Mat { ramp: number[]; night: number; relief: number; water?: boolean; rock?: number }
const list: Mat[] = []
const m = (ramp: number[], night: number = C.deep, relief = 1, extra: Partial<Mat> = {}): number => list.push({ ramp, night, relief, ...extra }) - 1
export const M = {
  deep: m([C.abyss, C.oceanDeep, C.oceanDeep, C.oceanMid, C.oceanMid, C.ocean], C.abyss, 0, { water: true }),
  sea: m([C.abyss, C.oceanDeep, C.oceanMid, C.oceanMid, C.ocean, C.ocean], C.abyss, 0, { water: true }),
  shelf: m([C.oceanDeep, C.oceanMid, C.ocean, C.ocean, C.oceanShallow, C.oceanShallow], C.abyss, 0, { water: true }),
  reef: m([C.oceanDeep, C.ocean, C.oceanShallow, C.cyan, C.cyan, C.ice], C.abyss, 0, { water: true }),
  beach: m([C.darkRock, C.ochre, C.desert, C.sand, C.sand, C.sand], C.deep, 0.5, { rock: 0.4 }),
  forest: m([C.deep, C.taiga, C.jungle, C.jungle, C.forest, C.grass]),
  rain: m([C.deep, C.taiga, C.taiga, C.jungle, C.jungle, C.forest]),
  taiga: m([C.deep, C.deep, C.taiga, C.taiga, C.jungle, C.tundra]),
  grass: m([C.taiga, C.jungle, C.forest, C.grass, C.grass, C.sulfur]),
  savanna: m([C.taiga, C.toxic, C.toxic, C.sulfur, C.sulfur, C.sand], C.deep, 1, { rock: 0.4 }),
  shrub: m([C.deep, C.taiga, C.toxic, C.toxic, C.sulfur, C.desert], C.deep, 1, { rock: 0.6 }),
  sand: m([C.maroon, C.rust, C.ochre, C.desert, C.desert, C.sand], C.deep, 1, { rock: 1 }),
  redRock: m([C.crust, C.maroon, C.rust, C.ember, C.ember, C.peach], C.deep, 1.3, { rock: 0.7 }),
  salt: m([C.darkRock, C.desert, C.sand, C.mist, C.snow, C.white], C.deep, 0.4, { rock: 0.4 }),
  rock: m([C.navy, C.darkRock, C.darkRock, C.rock, C.rock, C.haze], C.deep, 1.3, { rock: 0.8 }),
  tundra: m([C.deep, C.taiga, C.darkRock, C.tundra, C.tundra, C.haze], C.deep, 1, { rock: 0.4 }),
  snow: m([C.navy, C.steel, C.haze, C.glacier, C.snow, C.white], C.navy, 1),
  seaIce: m([C.navy, C.steel, C.haze, C.glacier, C.snow, C.white], C.navy, 0.6),
  crevasse: m([C.abyss, C.indigo, C.teal, C.teal, C.cyan, C.ice], C.deep, 1),
  regolith: m([C.abyss, C.navy, C.darkRock, C.rockyDust, C.rock, C.mist], C.deep, 1.2, { rock: 1 }),
  mare: m([C.abyss, C.deep, C.navy, C.darkRock, C.darkRock, C.rockyDust], C.deep, 1, { rock: 1 }),
  ray: m([C.navy, C.darkRock, C.rock, C.haze, C.mist, C.white], C.deep, 1.1, { rock: 0.5 }),
  europa: m([C.navy, C.steel, C.haze, C.mist, C.snow, C.white], C.navy, 0.8),
  linea: m([C.crust, C.maroon, C.rust, C.rust, C.ember, C.desert], C.deep, 0.8),
  glowIce: m([C.indigo, C.teal, C.cyan, C.cyan, C.ice, C.ice], C.teal, 0.4),
  basalt: m([C.void, C.crust, C.crust, C.maroon, C.darkRock, C.rock], C.crust, 1.2),
  melt: m([C.starDeepRed, C.starRed, C.lava, C.lava, C.starOrange, C.lavaBright], C.lava, 0.2),
  bright: m([C.lava, C.lava, C.lavaBright, C.lavaBright, C.starPale, C.starPale], C.lavaBright, 0),
  sulphur: m([C.crust, C.toxic, C.ochre, C.sulfur, C.sand, C.starPale], C.deep, 1),
  town: m([C.navy, C.slate, C.darkRock, C.rock, C.haze, C.mist], C.deep, 0.6),
  ruin: m([C.abyss, C.navy, C.darkRock, C.rock, C.rock, C.haze], C.deep, 1.4),
  moss: m([C.deep, C.taiga, C.jungle, C.tundra, C.tundra, C.sulfur], C.deep, 1),
  char: m([C.void, C.abyss, C.crust, C.crust, C.darkRock, C.rock], C.abyss, 1.2),
  canyon: m([C.void, C.crust, C.crust, C.maroon, C.maroon, C.rust], C.abyss, 1), scarp: m([C.crust, C.maroon, C.rust, C.ochre, C.desert, C.peach], C.deep, 1.3, { rock: 1 }),
} as const
export const MATS = list
export const matOfShade = (() => {
  const t = new Uint8Array(256).fill(M.rock)
  const set = (a: number, b: number): void => { t[a] = b }
  set(TERRAIN.deepWater, M.sea); set(TERRAIN.shallowWater, M.shelf); set(TERRAIN.beach, M.beach); set(TERRAIN.lowland, M.grass); set(TERRAIN.ice, M.snow); set(TERRAIN.snow, M.snow); set(TERRAIN.dune, M.sand); set(TERRAIN.basin, M.sand); set(TERRAIN.scar, M.char); set(TERRAIN.crust, M.basalt); set(TERRAIN.lava, M.melt); set(TERRAIN.regolith, M.regolith); set(TERRAIN.sulphur, M.sulphur); set(TERRAIN.tundra, M.tundra)
  const b = (k: number, v: number): void => set(BIOME_SHADE_BASE + k, v)
  b(BIOME.ocean, M.sea); b(BIOME.seaIce, M.seaIce); b(BIOME.lake, M.shelf); b(BIOME.iceSheet, M.snow); b(BIOME.tundra, M.tundra); b(BIOME.taiga, M.taiga); b(BIOME.temperateForest, M.forest); b(BIOME.grassland, M.grass); b(BIOME.shrubland, M.shrub); b(BIOME.hotDesert, M.sand); b(BIOME.savanna, M.savanna); b(BIOME.rainforest, M.rain); b(BIOME.wetland, M.rain); b(BIOME.alpine, M.rock); b(BIOME.beach, M.beach); b(BIOME.saltFlat, M.salt); b(BIOME.bareRock, M.rock)
  set(RIVER_SHADE, M.shelf)
  set(LIFE_SHADE.shoreLand, M.moss); set(LIFE_SHADE.shoreWater, M.shelf); set(LIFE_SHADE.bloomThin, M.shelf); set(LIFE_SHADE.bloom, M.reef); set(LIFE_SHADE.bloomDense, M.reef); set(LIFE_SHADE.reef, M.reef); set(LIFE_SHADE.iceTint, M.snow); set(LIFE_SHADE.iceVein, M.crevasse); set(LIFE_SHADE.iceGlow, M.glowIce)
  for (let k = CIV_SHADE_BASE; k < 256; k++) set(k, M.town)
  set(CIV_SHADE_RUIN, M.ruin)
  return t
})()

const SKIP = new Set<number>([20, 21, 22, 23, 24, 25, 26, 17, 18, 19, 44, 45])
export function nearest(r: number, g: number, b: number, skip = SKIP): number {
  let best = 0, bd = Infinity
  for (let c = 0; c < PALETTE_SIZE; c++) { if (skip.has(c)) continue; const dr = PALETTE_RGB[c * 3] - r, dg = PALETTE_RGB[c * 3 + 1] - g, db = PALETTE_RGB[c * 3 + 2] - b; const d = dr * dr * 0.9 + dg * dg * 1.2 + db * db * 0.9; if (d < bd) { bd = d; best = c } }
  return best
}
const luma = (r: number, g: number, b: number): number => 0.3 * r + 0.59 * g + 0.11 * b
/* The game's own rule for a world's tint (host metals, age, mass, cold, star colour), applied to the new ramps. */
export function rampsFor(look: PlanetLook, massEarth: number, tempK: number): Uint8Array {
  const tint = rockTintOf(look.metals, look.age, massEarth, tempK), gain = starGainOf(look.tone)
  const out = new Uint8Array(MATS.length * 6)
  MATS.forEach((mat, i) => mat.ramp.forEach((c, k) => {
    let r = PALETTE_RGB[c * 3], g = PALETTE_RGB[c * 3 + 1], b = PALETTE_RGB[c * 3 + 2]
    const a = tint !== null && mat.rock ? tint.amount * mat.rock * 0.9 : 0
    if (a > 0 && tint) { const s = luma(r, g, b) / Math.max(1, luma(...tint.rgb as [number, number, number])); r = r * (1 - a) + tint.rgb[0] * s * a; g = g * (1 - a) + tint.rgb[1] * s * a; b = b * (1 - a) + tint.rgb[2] * s * a }
    if (gain) { r *= gain[0]; g *= gain[1]; b *= gain[2] }
    out[i * 6 + k] = SKIP.has(c) || (a === 0 && !gain) ? c : nearest(r, g, b)
  }))
  return out
}
