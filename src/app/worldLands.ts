import { WORLD_CLASS_CODES } from '../features/worlds/frame'
import { inputsOfKey, planetOf } from '../features/worlds/script'
import type { LandKey } from '../features/worlds/types'
import { planetSeed } from '../surface/seed'
import { starSystemSeed } from '../systems/seed'
import { landSlice, startLand, type LandBuild } from '../systems/world/globeLand'
import type { Land } from '../systems/world/land'

/* The page's copy of a home world's land (LB-124 W4, design 3.3): built from the land key the world row ships (class, wet, bare, under ice, temperature), never from the globe's live state, with the same pure build the worker runs, so every region and habitable cell matches the sim's. A build runs one slice a frame (about 8 ms over four frames) and the last few lands are kept. */
export interface WorldRowKey {
  sysId: number
  slot: number
  cls: number
  bits: number
  tempK: number
}

const KEPT = 4

export function landKeyOfRow(worldSeed: number, row: WorldRowKey): LandKey {
  const planet = planetOf(worldSeed, row.sysId, row.slot)
  return {
    sysId: row.sysId,
    slot: row.slot,
    seed: planetSeed(starSystemSeed(worldSeed, row.sysId), planet.index),
    cls: WORLD_CLASS_CODES[row.cls] ?? 'temperate',
    wet: row.bits & 1,
    bare: (row.bits >> 1) & 1,
    tempK: row.tempK,
    under: (row.bits >> 2) & 1,
  }
}

export function keyText(key: LandKey): string {
  return `${key.seed}|${key.cls}|${key.wet}${key.bare}${key.under}|${key.tempK}`
}

export class WorldLands {
  private readonly builds = new Map<string, LandBuild>()
  private sliced = -1

  constructor(private readonly worldSeed: number) {}

  /* The land of a row's key: at most one slice a frame (`frame` is the caller's tick count); null until it is built. */
  landOf(row: WorldRowKey, frame: number): Land | null {
    const key = landKeyOfRow(this.worldSeed, row)
    const text = keyText(key)
    let build = this.builds.get(text)
    if (build === undefined) {
      build = startLand(inputsOfKey(this.worldSeed, key), key.under === 1)
      if (this.builds.size >= KEPT) {
        const oldest = this.builds.keys().next().value
        if (oldest !== undefined) {
          this.builds.delete(oldest)
        }
      }
    } else {
      this.builds.delete(text)
    }
    this.builds.set(text, build)
    if (build.land === null && frame !== this.sliced) {
      this.sliced = frame
      landSlice(build)
    }
    return build.land
  }
}
