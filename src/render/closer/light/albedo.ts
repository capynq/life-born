import { M, MAT_NAMES, type MatName } from '../mats.constants'
import type { GroundTint } from '../bake/ask'
import type { CloserSite } from '../types'
import { PATCH_COLS, PATCH_ROWS } from '../types'
import { BARE, BIOME_HEX, CLIMATE, MAT_HEX, SEASON_HEX, SNOWED } from './albedo.constants'

export const rgbOf = (hex: string): [number, number, number] => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]

function put(out: Uint8Array, tones: Partial<Record<MatName, string>>, share = 1): void {
  for (const [name, hex] of Object.entries(tones) as [MatName, string][]) {
    const at = M[name] * 3
    rgbOf(hex).forEach((v, c) => {
      out[at + c] = Math.round(out[at + c] + (v - out[at + c]) * share)
    })
  }
}

/* The biome that covers most of the land near the town. */
export function biomeOf(site: CloserSite): number {
  const tally = new Map<number, number>()
  const [ci, cj] = [PATCH_COLS >> 1, PATCH_ROWS >> 1]
  let best = -1
  for (let j = 0; j < PATCH_ROWS; j++) {
    for (let i = 0; i < PATCH_COLS; i++) {
      const k = j * PATCH_COLS + i
      if (site.water[k] > 0.5 || BIOME_HEX[site.biome[k]] === undefined) {
        continue
      }
      const n = (tally.get(site.biome[k]) ?? 0) + 1 / (1 + Math.hypot(i - ci, j - cj))
      tally.set(site.biome[k], n)
      if (best < 0 || n > (tally.get(best) ?? 0)) {
        best = site.biome[k]
      }
    }
  }
  return best
}

/* The bare ground takes the colour of the world's own rock, as light or dark as it was. */
function stain(out: Uint8Array, rock: GroundTint): void {
  const light = (rock.rgb[0] * 3 + rock.rgb[1] * 6 + rock.rgb[2]) / 10
  for (const [name, share] of Object.entries(BARE) as [MatName, number][]) {
    const at = M[name] * 3
    const own = (out[at] * 3 + out[at + 1] * 6 + out[at + 2]) / 10
    for (let c = 0; c < 3; c++) {
      const to = Math.min(255, (rock.rgb[c] / light) * own)
      out[at + c] = Math.round(out[at + c] + (to - out[at + c]) * rock.amount * share)
    }
  }
}

/* `season`: 0 spring, 1 summer, 2 autumn, 3 winter and the turns between; `turns` how much of a year the world has (0 where its axis stands upright). How far the year changes a land, and whether its winter is white, follows from the land. */
export function layAlbedo(site: CloserSite, people: Partial<Record<MatName, string>>, season: number, turns: number, out: Uint8Array, rock: GroundTint | null = null): Uint8Array {
  const home = biomeOf(site)
  const climate = CLIMATE[home] ?? { turns: 0, snow: 0 }
  MAT_NAMES.forEach((name) => put(out, { [name]: MAT_HEX[name] }))
  put(out, BIOME_HEX[home] ?? {})
  const from = Math.floor(season) % 4
  const share = season - Math.floor(season)
  put(out, SEASON_HEX[from], turns * climate.turns * (1 - share))
  put(out, SEASON_HEX[(from + 1) % 4], turns * climate.turns * share)
  put(out, people)
  if (rock !== null) {
    stain(out, rock)
  }
  const winter = Math.max(0, 1 - Math.abs(((season + 5) % 4) - 0) * 1.6, 1 - Math.abs(((season + 5) % 4) - 4) * 1.6)
  const white = winter * turns * climate.snow
  if (white > 0) {
    for (const [name, share] of Object.entries(SNOWED) as [MatName, number][]) {
      put(out, { [name]: MAT_HEX.snow }, share * white)
    }
  }
  return out
}
