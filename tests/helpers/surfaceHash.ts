import type { CivLook } from '../../src/surface/civLook'
import type { PlanetLook } from '../../src/surface/look'
import type { PlanetClass, PlanetSpec } from '../../src/systems/types'

export const ALL_CLASSES: readonly PlanetClass[] = ['lava', 'desert', 'ocean', 'temperate', 'frozen', 'super-earth', 'gas-giant', 'ice-giant', 'barren', 'greenhouse', 'sub-neptune', 'hot-jupiter', 'icy-ocean']

const FNV_OFFSET = 0x811c9dc5
const FNV_PRIME = 0x01000193
const CIV: CivLook = { stage: 3, hue: 4, cover: 0.3, mode: 0, ice: false, colony: false }

type Fields = Record<string, unknown>

/* The surface code under test: the tree's own, or an older copy of it when the pins are taken. */
export interface SurfaceCode {
  generateSurface(planet: PlanetSpec, cls: PlanetClass, seed: number): unknown
  generateClimate(surface: never, planet: PlanetSpec, tempK: number, season: number, tilt: undefined, look: PlanetLook): unknown
}

/* FNV-1a over every array and number of the maps, by field name. */
export function mapHash(maps: readonly unknown[]): number {
  let hash = FNV_OFFSET
  const add = (bytes: Uint8Array): void => {
    for (const byte of bytes) {
      hash = Math.imul(hash ^ byte, FNV_PRIME) >>> 0
    }
  }
  for (const map of maps) {
    const fields = map as Fields
    for (const name of Object.keys(fields).sort()) {
      const value = fields[name]
      if (ArrayBuffer.isView(value)) {
        add(new Uint8Array(value.buffer, value.byteOffset, value.byteLength))
      } else if (typeof value === 'number') {
        add(new Uint8Array(Float64Array.of(value).buffer))
      }
    }
  }
  return hash
}

/* Three worlds of one class, wet and dry, near and far, bare and under a people: their ground and their painted climate. */
export function classHash(code: SurfaceCode, planets: readonly PlanetSpec[], cls: PlanetClass): number {
  const maps: unknown[] = []
  for (let k = 0; k < 3; k++) {
    const planet = { ...planets[k % planets.length], wet: k !== 1, bare: k === 2 }
    const surface = code.generateSurface(planet, cls, 900 + k * 77)
    const look: PlanetLook = { metals: 1, age: 1000, tone: 0.55, lum: 1, ...(k === 0 ? {} : { life: 3 + k }), ...(k === 2 ? { civ: CIV } : {}) }
    maps.push(surface, code.generateClimate(surface as never, planet, 240 + k * 45, k * 0.3, undefined, look))
  }
  return mapHash(maps)
}
