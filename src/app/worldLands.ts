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

/* The key a snapshot names (its `land` text, features/worlds landKeyText: system, slot, class, wet, bare, temperature, under), on the planet of this world seed; null for a text that is not one. */
export function landKeyOfText(worldSeed: number, text: string | undefined): LandKey | null {
  const part = text === undefined ? [] : text.split(':')
  if (part.length !== 7) {
    return null
  }
  const [sysId, slot, wet, bare, tempK, under] = [part[0], part[1], part[3], part[4], part[5], part[6]].map(Number)
  if (![sysId, slot, wet, bare, tempK, under].every(Number.isFinite) || !(WORLD_CLASS_CODES as readonly string[]).includes(part[2])) {
    return null
  }
  const planet = planetOf(worldSeed, sysId, slot)
  return { sysId, slot, seed: planetSeed(starSystemSeed(worldSeed, sysId), planet.index), cls: part[2], wet, bare, tempK, under }
}

export class WorldLands {
  private readonly builds = new Map<string, LandBuild>()
  private sliced = -1

  constructor(private readonly worldSeed: number) {}

  /* The land of a row's key: at most one slice a frame (`frame` is the caller's tick count); null until it is built. */
  landOf(row: WorldRowKey, frame: number): Land | null {
    return this.landOfKey(landKeyOfRow(this.worldSeed, row), frame)
  }

  /* The same for a key (a snapshot's own land). */
  landOfKey(key: LandKey, frame: number): Land | null {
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
