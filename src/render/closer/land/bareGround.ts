import { N_UP, slopeLeaning } from '../light/normals'
import { M } from '../mats.constants'
import { FORE, PLAIN, type Field } from './field'
import type { Landform } from './landform'
import { BEACH, DEEP, SHELF, SHORE } from './landform.constants'

function waterMat(wet: number, stream: number, dither: number): number {
  if (stream < 0 && wet <= SHORE) {
    return M.river
  }
  const depth = wet - SHORE + (dither - 0.5) * 0.05
  return depth > DEEP ? M.deep : depth > SHELF ? M.sea : M.shallow
}

/* The floor of the sea under the ice: silt in long ripples, weed in its hollows, and here and there a crack where the deep heat glows. */
function seaFloor(land: Landform, x: number, y: number, steep: number, dither: number): number {
  const { noise } = land
  const u = land.grain.x(x, y)
  const v = land.grain.y(x, y)
  const n = noise.fbm(u / 23, v / 23)
  const crack = noise.fbm(u / 70 + 5, v / 70 + 60)
  if (Math.abs(crack - 0.5) < 0.0045 && noise.fbm(u / 48 + 90, v / 48) > 0.55) {
    return dither > 0.4 ? M.ember : M.fire
  }
  if (steep > 0.6 + (dither - 0.5) * 0.3 || Math.abs(crack - 0.5) < 0.016) {
    return n > 0.56 ? M.rockA : n > 0.42 ? M.rockB : M.rockC
  }
  const weed = noise.fbm(u / 36 + 31, v / 36) + (dither - 0.5) * 0.12
  if (weed > 0.56) {
    return weed > 0.64 ? M.grassC : weed > 0.6 ? M.grassB : M.grassA
  }
  const wave = noise.at(u / 30 + 8, v / 8 + noise.at(u / 50, v / 30 + 12) * 3)
  return Math.abs(wave - 0.5) < 0.05 && dither > 0.34 ? M.snowDark : n > 0.62 ? M.mud : M.snow
}

/* What is known of one spot of ground: how near the sea and a river are, how it leans, how high it is, and a grain of chance. */
interface Lie {
  wet: number
  stream: number
  steep: number
  high: number
  dither: number
}

function groundMat(land: Landform, x: number, y: number, lie: Lie): number {
  const { wet, stream, steep, high, dither } = lie
  const { noise } = land
  const u = land.grain.x(x, y)
  const v = land.grain.y(x, y)
  const n = noise.fbm(u / 23, v / 23)
  const cold = land.cold(x, y) * 0.86 + (n - 0.5) * 0.5 + high * 0.01
  if (steep > 0.85 + (dither - 0.5) * 0.3) {
    return n > 0.56 ? M.rockA : n > 0.42 ? M.rockB : M.rockC
  }
  if (cold > 0.66 + (dither - 0.5) * 0.2) {
    return n + dither * 0.16 > 0.62 ? M.snowDark : M.snow
  }
  const beach = wet > SHORE - BEACH * (0.6 + n) || (stream < 1.6 && noise.at(u / 13, v / 13) > 0.55)
  if (beach && steep < 0.5) {
    return wet > SHORE - BEACH * 0.3 ? M.wetSand : M.sand
  }
  /* Water makes the desert green along its banks. */
  const sandy = land.sandy(x, y) + (n - 0.5) * 0.9 - 0.55 * Math.max(0, 1 - stream / 26)
  if (sandy > 0.5 + (dither - 0.5) * 0.14) {
    /* The wind lays the sand in long low waves: a line of shade behind each crest, broken here and there. */
    const wave = noise.at(u / 34 + 8, v / 9 + noise.at(u / 50, v / 30 + 12) * 3)
    return Math.abs(wave - 0.5) < 0.03 + n * 0.03 && dither > 0.34 ? M.sandDark : M.sand
  }
  if (sandy > 0.3 + (dither - 0.5) * 0.16) {
    return M.dry
  }
  const g = n + (dither - 0.5) * 0.1 + (noise.at(u / 6, v / 6) - 0.5) * 0.12
  return g > 0.6 ? M.grassC : g > 0.47 ? M.grassB : g > 0.4 ? M.grassA : M.meadow
}

/* The land with nothing on it: heights, what the ground is and which way it leans. */
export function layGround(f: Field, land: Landform): void {
  const { ox, oy } = f.frame
  for (let j = 0, c = 0; j < f.h; j++) {
    const y = (j - oy) / FORE
    for (let i = 0; i < f.w; i++, c++) {
      const x = i - ox
      const wet = land.water(x, y)
      const stream = land.river(x, y)
      const u = land.grain.x(x, y)
      const v = land.grain.y(x, y)
      const dither = land.noise.at(u / 4.6 + 30, v / 4.6) * 0.7 + land.noise.at(u / 1.9, v / 1.9 + 50) * 0.3
      const water = wet > SHORE || stream < 0
      const high = land.height(x, y)
      const dx = land.height(x + 2, y) - land.height(x - 2, y)
      const dy = land.height(x, y + 2) - land.height(x, y - 2)
      const steep = Math.hypot(dx, dy) / 4
      const top = water ? 0 : Math.max(1, Math.round(high))
      f.top[c] = top
      f.ground[c] = top
      f.base[c] = 0
      f.eave[c] = top - 3
      f.matTop[c] = water ? waterMat(wet, stream, dither) : land.deep ? seaFloor(land, x, y, steep, dither) : groundMat(land, x, y, { wet, stream, steep, high, dither })
      f.matWall[c] = water ? M.shallow : f.matTop[c]
      f.facing[c] = water || steep < 0.1 + dither * 0.14 ? N_UP : slopeLeaning(-dx, -dy)
      f.wallTo[c] = f.facing[c]
      f.pattern[c] = PLAIN
      f.along[c] = 0
      f.owner[c] = 0
    }
  }
}
