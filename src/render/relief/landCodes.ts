import { BIOME, BIOME_SHADE_BASE, CIV_SHADE_RUIN, CIV_SHADE_SCORCH } from '../../surface/biomes'
import { civMarksOf, lifeRungOf } from '../../surface/markedLand'
import type { Climate } from '../../surface/types'
import { YOUNG_FOREST, YOUNG_RAINFOREST, YOUNG_TAIGA, YOUNG_WOODS_RUNG } from './landCodes.constants'

const YOUNG: ReadonlyMap<number, number> = new Map([
  [BIOME_SHADE_BASE + BIOME.taiga, YOUNG_TAIGA],
  [BIOME_SHADE_BASE + BIOME.temperateForest, YOUNG_FOREST],
  [BIOME_SHADE_BASE + BIOME.rainforest, YOUNG_RAINFOREST],
])

const lands = new WeakMap<Uint8Array, Uint8Array>()

/* The shades a world's ground is drawn from (LB-134): its map with the ground put back under a people's towns, which are lights and fields of their own (render/towns), its scorch and ruins kept, and a young world's woods marked as such. A people under the ice keeps its glow along the cracks. The same map gives the same array, so a people that grows changes nothing here. */
export function landShades(shade: Uint8Array): Uint8Array {
  const hit = lands.get(shade)
  if (hit !== undefined) {
    return hit
  }
  const marks = civMarksOf(shade)
  let land = shade
  if (marks !== undefined && !marks.civ.ice) {
    const under = landShades(marks.under)
    land = shade.some((code) => code === CIV_SHADE_SCORCH || code === CIV_SHADE_RUIN) ? under.map((code, cell) => (shade[cell] === CIV_SHADE_SCORCH || shade[cell] === CIV_SHADE_RUIN ? shade[cell] : code)) : under
  } else if (lifeRungOf(shade) === YOUNG_WOODS_RUNG) {
    land = shade.map((code) => YOUNG.get(code) ?? code)
  }
  lands.set(shade, land)
  return land
}

/* The same for a climate, each cell of a world part way through a change from its own side. */
export function landOf(climate: Climate): Uint8Array {
  const { mix } = climate
  if (mix === undefined || climate.plain === undefined) {
    return landShades(climate.shade)
  }
  const hit = lands.get(climate.plain)
  if (hit !== undefined) {
    return hit
  }
  const a = landOf(mix.a.climate)
  const b = landOf(mix.b.climate)
  const land = a.map((code, cell) => (mix.toB[cell] === 1 ? b[cell] : code))
  lands.set(climate.plain, land)
  return land
}
