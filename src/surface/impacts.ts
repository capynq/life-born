import { unitDirection } from './geometry'
import { TERRAIN } from './terrain'
import type { Surface } from './types'

export interface Impact {
  lat: number
  lon: number
  radiusCells: number
  time: number
}

export type Crater = Pick<Impact, 'lat' | 'lon' | 'radiusCells'>

const RIM_WIDTH = 0.25
const CRATER_DEPTH = 0.22
const RIM_HEIGHT = 0.07
const EJECTA_HEIGHT = 0.025
const EJECTA_SPAN = 3.2
const RAYS = 9
const SCAR_EXTENT = 1.05
const MOLTEN_DAYS = 3
const SPLASH_DAYS = 0.6
const SPLASH_CENTER = 1.3
const SPLASH_HALF_WIDTH = 0.6
const MEMO_LIMIT = 24
const TIME_BUCKETS_PER_DAY = 16
const TAU = 2 * Math.PI
const RAY_TERRAIN_LEVEL = 0.85
const RAY_TERRAIN_REACH = 2.2

const memo = new WeakMap<Surface, Map<string, Surface>>()

function isWater(code: number): boolean {
  return code === TERRAIN.deepWater || code === TERRAIN.shallowWater
}

function versionKey(impacts: readonly Impact[], gameTime: number, dayLen: number): string {
  let key = `${Math.floor((gameTime / dayLen) * TIME_BUCKETS_PER_DAY)}|${dayLen}`
  for (const impact of impacts) {
    key += `;${impact.lat},${impact.lon},${impact.radiusCells},${impact.time}`
  }
  return key
}

export function applyImpacts(surface: Surface, impacts: readonly Impact[], gameTime: number, dayLen = 60): Surface {
  const active = impacts.filter((impact) => impact.time <= gameTime)
  if (active.length === 0) {
    return surface
  }
  const key = versionKey(active, gameTime, dayLen)
  let cache = memo.get(surface)
  if (cache === undefined) {
    cache = new Map()
    memo.set(surface, cache)
  }
  const hit = cache.get(key)
  if (hit !== undefined) {
    return hit
  }

  const { cols, rows } = surface
  const n = cols * rows
  const height = Float32Array.from(surface.height)
  const terrain = Uint8Array.from(surface.terrain)
  const glow = new Float32Array(n)
  const splash = new Float32Array(n)
  const dirs = new Float64Array(n * 3)
  const tmp = new Float64Array(3)
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      unitDirection(col, row, cols, rows, tmp)
      const o = (row * cols + col) * 3
      dirs[o] = tmp[0]
      dirs[o + 1] = tmp[1]
      dirs[o + 2] = tmp[2]
    }
  }
  const cellRad = Math.PI / rows

  for (const impact of active) {
    const cl = Math.cos(impact.lat)
    const cx = cl * Math.cos(impact.lon)
    const cy = Math.sin(impact.lat)
    const cz = cl * Math.sin(impact.lon)
    const centerRow = Math.min(rows - 1, Math.max(0, Math.floor(((Math.PI / 2 - impact.lat) / Math.PI) * rows)))
    const centerCol = Math.floor(((impact.lon + Math.PI) / TAU) * cols) % cols
    const ocean = isWater(surface.terrain[centerRow * cols + centerCol])
    const age = (gameTime - impact.time) / dayLen
    const radRad = impact.radiusCells * cellRad
    const east = [-Math.sin(impact.lon), 0, Math.cos(impact.lon)]
    const north = [-Math.sin(impact.lat) * Math.cos(impact.lon), Math.cos(impact.lat), -Math.sin(impact.lat) * Math.sin(impact.lon)]

    const reachRad = Math.min(Math.PI, EJECTA_SPAN * radRad)
    const cosReach = Math.cos(reachRad)
    for (let i = 0; i < n; i++) {
      const o = i * 3
      const dot = dirs[o] * cx + dirs[o + 1] * cy + dirs[o + 2] * cz
      if (dot < cosReach) {
        continue
      }
      const x = Math.acos(dot > 1 ? 1 : dot < -1 ? -1 : dot) / radRad
      if (x > EJECTA_SPAN) {
        continue
      }
      if (ocean) {
        if (age < SPLASH_DAYS && x > SPLASH_CENTER - SPLASH_HALF_WIDTH && x < SPLASH_CENTER + SPLASH_HALF_WIDTH) {
          const ring = (1 - age / SPLASH_DAYS) * (1 - Math.abs(x - SPLASH_CENTER) / SPLASH_HALF_WIDTH)
          if (ring > splash[i]) {
            splash[i] = ring
          }
        }
        continue
      }
      if (x < 1) {
        height[i] -= CRATER_DEPTH * (1 - x * x)
        if (age < MOLTEN_DAYS) {
          const molten = (1 - age / MOLTEN_DAYS) * (1 - x)
          if (molten > glow[i]) {
            glow[i] = molten
          }
        }
      }
      if (x < SCAR_EXTENT) {
        terrain[i] = TERRAIN.scar
      }
      if (x < 1 + RIM_WIDTH && x > 1 - RIM_WIDTH) {
        height[i] += RIM_HEIGHT * (1 - Math.abs(x - 1) / RIM_WIDTH)
      } else if (x >= 1 + RIM_WIDTH) {
        const a = dirs[o] * east[0] + dirs[o + 1] * east[1] + dirs[o + 2] * east[2]
        const b = dirs[o] * north[0] + dirs[o + 1] * north[1] + dirs[o + 2] * north[2]
        const theta = Math.atan2(b, a)
        height[i] += (EJECTA_HEIGHT * rayShape(theta)) / (x * x)
      }
    }
  }

  const derived: Surface = { ...surface, height, terrain, glow, splash }
  if (cache.size >= MEMO_LIMIT) {
    const oldest = cache.keys().next().value
    if (oldest !== undefined) {
      cache.delete(oldest)
    }
  }
  cache.set(key, derived)
  return derived
}

function rayShape(theta: number): number {
  return 0.5 + 0.5 * Math.cos(RAYS * theta)
}

export function stampCraters(height: Float32Array, terrain: Uint8Array, cols: number, rows: number, craters: readonly Crater[]): void {
  const cellRad = Math.PI / rows
  const colRad = TAU / cols
  const dir = new Float64Array(3)
  for (const crater of craters) {
    const cl = Math.cos(crater.lat)
    const cx = cl * Math.cos(crater.lon)
    const cy = Math.sin(crater.lat)
    const cz = cl * Math.sin(crater.lon)
    const radRad = crater.radiusCells * cellRad
    const reachRad = Math.min(Math.PI, EJECTA_SPAN * radRad)
    const cosReach = Math.cos(reachRad)
    const lonSpan = Math.sin(reachRad) / Math.max(cl, 1e-9)
    const halfCols = lonSpan >= 1 ? cols : Math.min(cols, Math.ceil(Math.asin(lonSpan) / colRad) + 1)
    const halfRows = Math.ceil(reachRad / cellRad) + 1
    const centerRow = Math.min(rows - 1, Math.max(0, Math.floor(((Math.PI / 2 - crater.lat) / Math.PI) * rows)))
    const centerCol = Math.floor(((crater.lon + Math.PI) / TAU) * cols) % cols
    const wide = 2 * halfCols + 1 >= cols
    const span = wide ? cols : 2 * halfCols + 1
    const firstCol = centerCol - halfCols
    const east0 = -Math.sin(crater.lon)
    const east2 = Math.cos(crater.lon)
    const north0 = -cy * Math.cos(crater.lon)
    const north1 = cl
    const north2 = -cy * Math.sin(crater.lon)

    for (let row = Math.max(0, centerRow - halfRows); row <= Math.min(rows - 1, centerRow + halfRows); row++) {
      for (let s = 0; s < span; s++) {
        const col = wide ? s : (((firstCol + s) % cols) + cols) % cols
        unitDirection(col, row, cols, rows, dir)
        const dot = dir[0] * cx + dir[1] * cy + dir[2] * cz
        if (dot < cosReach) {
          continue
        }
        const x = Math.acos(Math.min(1, Math.max(-1, dot))) / radRad
        if (x > EJECTA_SPAN) {
          continue
        }
        const i = row * cols + col
        if (x < 1) {
          height[i] -= CRATER_DEPTH * (1 - x * x)
        }
        if (x < SCAR_EXTENT) {
          terrain[i] = TERRAIN.scar
        }
        if (x < 1 + RIM_WIDTH && x > 1 - RIM_WIDTH) {
          height[i] += RIM_HEIGHT * (1 - Math.abs(x - 1) / RIM_WIDTH)
        } else if (x >= 1 + RIM_WIDTH) {
          const a = dir[0] * east0 + dir[2] * east2
          const b = dir[0] * north0 + dir[1] * north1 + dir[2] * north2
          const rays = rayShape(Math.atan2(b, a))
          height[i] += (EJECTA_HEIGHT * rays) / (x * x)
          if (rays > RAY_TERRAIN_LEVEL && x < RAY_TERRAIN_REACH && terrain[i] === TERRAIN.regolith) {
            terrain[i] = TERRAIN.ejecta
          }
        }
      }
    }
  }
}
