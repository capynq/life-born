import { BIOME } from '../../surface/biomes'
import { FAMILY, PATCH_COLS, PATCH_ROWS, type CloserSite } from './types'

export function emptySite(key: number, biome: number): CloserSite {
  const n = PATCH_COLS * PATCH_ROWS
  return { key, water: new Float32Array(n), rough: new Float32Array(n), river: new Uint8Array(n), cold: new Float32Array(n), sand: new Float32Array(n), shallow: new Float32Array(n), biome: new Uint8Array(n).fill(biome), down: new Int16Array(n).fill(-1) }
}

const clamp = (v: number): number => Math.max(0, Math.min(1, v))

/* Lands made by hand for the sheets and the tests, one for each way of building: a wooded coast with a river out of the hills, a desert river between mesas, a cold fjord under snow, a shelf sea with bars and islands. */
export function siteFor(family: number, key = 0x51 + family): CloserSite {
  const home = [BIOME.temperateForest, BIOME.hotDesert, BIOME.taiga, BIOME.beach, BIOME.iceSheet][family]
  const site = emptySite(key, home)
  const [ci, cj] = [PATCH_COLS >> 1, PATCH_ROWS >> 1]
  for (let j = 0; j < PATCH_ROWS; j++) {
    for (let i = 0; i < PATCH_COLS; i++) {
      const k = j * PATCH_COLS + i
      const [dx, dy] = [i - ci, j - cj]
      if (family === FAMILY.tidewright) {
        site.water[k] = 1
        site.shallow[k] = clamp(1.2 - Math.hypot(dx, dy) * 0.3 + 0.4 * Math.cos(dx * 2.1 + dy * 1.7))
      } else if (family === FAMILY.sandcourt) {
        site.rough[k] = clamp(-(dx * 0.5 + dy * 0.9) * 0.45 - 0.2) + (dx > 3 && dy > 0 ? 0.6 : 0)
        site.sand[k] = 1
      } else if (family === FAMILY.frostholm) {
        site.water[k] = clamp((dy * 0.8 - dx * 0.35 - 0.7) * 0.9)
        site.rough[k] = clamp(-(dy * 0.8 - dx * 0.2) * 0.6 - 0.1)
        site.cold[k] = clamp(0.42 - dy * 0.12)
      } else {
        site.water[k] = clamp((dx * 0.55 + dy * 0.8 - 0.8) * 0.9)
        site.rough[k] = clamp(-(dx * 0.55 + dy * 0.8) * 0.4 - 0.25)
        site.biome[k] = dx + dy > 1 ? BIOME.grassland : home
      }
    }
  }
  if (family !== FAMILY.tidewright) {
    const lean = family === FAMILY.sandcourt ? 0.25 : family === FAMILY.frostholm ? -0.4 : 0.6
    let last = -1
    for (let j = 0; j < PATCH_ROWS; j++) {
      const i = Math.round(ci + (j - cj) * lean)
      const k = j * PATCH_COLS + i
      if (i < 0 || i >= PATCH_COLS || (family !== FAMILY.sandcourt && j > cj + 2)) {
        continue
      }
      if (last >= 0) {
        site.down[last] = k
      }
      site.river[k] = 1
      last = k
    }
  }
  return site
}
