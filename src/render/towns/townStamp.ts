import type { SpriteBuffers } from '../closeGlobeSprite'
import type { Shading } from '../closeGlobeShade'
import { TAU } from '../globeLight'
import { VEIL_ZERO } from '../relief/cloud.constants'
import type { CloudView } from '../relief/cloudView'
import {
  GOLDEN, GOLDEN_SHARE, PLASTIC, TWIST,
  CLASS_FROM_R, CORE_SHARE, DAY_FROM_LIT, DAY_FROM_R, FACING_FROM, HIDDEN_FROM, LIGHT, LIGHT_INK, LIGHTS_FULL, LIGHTS_ON, MOST_LIGHTS, ROAD_FROM_R, ROAD_GAP_PX, ROAD_INK, ROAD_STEP, SPREAD_LEAST, SPREAD_LOOSE, SPREAD_POWER,
  SPREAD_PX, SPREAD_TURN, TOWN_DAY, TOWN_DAY_CORE, VEILED_FROM, WARM_SHARE, WATER_NIGHT,
} from './towns.constants'
import type { TownGlow } from './townGlow'
import type { TownSites } from './townSites'

/* The lights of every town, from its middle outward: each its way and its distance in pixels, a little out of line. */
const POINTS = Float32Array.from({ length: MOST_LIGHTS * 2 }, (_, i) => {
  const k = i >> 1
  const r = k === 0 ? 0 : SPREAD_PX * k ** SPREAD_POWER * (SPREAD_LEAST + SPREAD_LOOSE * ((k * PLASTIC) % 1))
  return r * (i % 2 === 0 ? Math.cos(k * GOLDEN + Math.sin(k * TWIST) * SPREAD_TURN) : Math.sin(k * GOLDEN + Math.sin(k * TWIST) * SPREAD_TURN))
})
const TURN_OVER = Float32Array.from({ length: MOST_LIGHTS }, (_, k) => (k * GOLDEN_SHARE) % 1)

export interface TownFrame {
  s: Shading
  buf: SpriteBuffers
  glow: TownGlow
  /* The pixel of the sprite the globe's middle sits on. */
  half: number
  halfY: number
  /* The clouds above the towns; null where none are drawn. */
  clouds: CloudView | null
}

/* How thick the cloud over a place is just now, in steps of light it takes. */
function veiled(clouds: CloudView | null, turns: number, at: number, lat: number): number {
  if (clouds === null || clouds.shown === null) {
    return 0
  }
  const { texels, width } = clouds.veil
  const lon = at + turns
  const thick = (texels[Math.min((width >> 1) - 1, (lat * (width >> 1)) | 0) * width + (((lon - Math.floor(lon)) * width) | 0)] & 255) - VEIL_ZERO
  return thick >= HIDDEN_FROM ? 2 : thick >= VEILED_FROM ? 1 : 0
}

/* Whether the pixel took the light. */
function light(buf: SpriteBuffers, x: number, y: number, ink: number, dry: boolean): boolean {
  if (x < 0 || y < 0 || x >= buf.size || y >= buf.size) {
    return false
  }
  const k = y * buf.stride + x
  if (buf.cover[k] === 0 || (dry && buf.index[k] === WATER_NIGHT)) {
    return false
  }
  buf.index[k] = ink
  return true
}

/* Stamps the towns onto a globe just shaded: lights on its night side, coming on at dusk from the middle of each town outward, and by day a pale speck for each large one. A town turns with the ground as one piece. `from` and `to` bound the share of its lights drawn, for a set of towns that takes over from another. */
export function stampTowns(f: TownFrame, towns: TownSites, from: number, to: number): void {
  const { s, buf, glow, half, halfY, clouds } = f
  const { R, viewCt: ct, viewSt: st } = s
  const turn = -s.rotTurns * TAU - Math.PI
  const cp = Math.cos(turn)
  const sp = Math.sin(turn)
  const dry = !towns.afloat
  if (R >= ROAD_FROM_R && towns.places.length > 0 && from < to) {
    roads(f, towns, cp, sp)
  }
  for (const t of towns.sites) {
    if (R < CLASS_FROM_R[t.cls]) {
      continue
    }
    const qz = t.x * sp + t.z * cp
    const z = -t.y * st + qz * ct
    if (z <= FACING_FROM) {
      continue
    }
    const u = t.x * cp - t.z * sp
    const v = t.y * ct + qz * st
    const lit = s.ambient > 0 ? LIGHTS_FULL : u * s.lx + v * s.ly + z * s.lz
    const x = Math.round(half + u * R - 0.5)
    const y = Math.round(halfY - v * R - 0.5)
    if (lit > LIGHTS_ON) {
      if (lit > DAY_FROM_LIT && t.cls >= 2 && R >= DAY_FROM_R && veiled(clouds, s.cloudTurns, t.lon, t.lat) === 0 && t.phase >= from && t.phase < to) {
        light(buf, x, y, TOWN_DAY, false)
        if (t.cls > 2) {
          light(buf, x + 1, y, TOWN_DAY_CORE, false)
        }
      }
      continue
    }
    const dims = veiled(clouds, s.cloudTurns, t.lon, t.lat)
    const n = Math.min(MOST_LIGHTS, Math.max(1, Math.ceil(((t.reach * R) / SPREAD_PX) ** (1 / SPREAD_POWER))))
    const on = lit <= LIGHTS_FULL ? n : Math.ceil((n * (LIGHTS_ON - lit)) / (LIGHTS_ON - LIGHTS_FULL))
    const eu = t.eastX * cp - t.eastZ * sp
    const eq = t.eastX * sp + t.eastZ * cp
    const nu = t.northX * cp - t.northZ * sp
    const nv = t.northY * ct + (t.northX * sp + t.northZ * cp) * st
    const warm = Math.max(1, n * WARM_SHARE)
    const core = n * CORE_SHARE
    for (let k = 0; k < on; k++) {
      const part = (TURN_OVER[k] + t.phase) % 1
      if (part < from || part >= to) {
        continue
      }
      const level = Math.min(t.top, k < core && t.cls >= 2 ? LIGHT.core : k < warm && (t.cls >= 1 || t.top > LIGHT.warm) ? LIGHT.warm : LIGHT.dim) - dims
      if (level <= LIGHT.out) {
        continue
      }
      const a = POINTS[2 * k] * t.cos - POINTS[2 * k + 1] * t.sin * t.flat
      const b = POINTS[2 * k] * t.sin + POINTS[2 * k + 1] * t.cos * t.flat
      const px = x + Math.round(a * eu + b * nu)
      const py = y - Math.round(a * eq * st + b * nv)
      if (light(buf, px, py, LIGHT_INK[level], dry && k > 0)) {
        glow.add(py * buf.stride + px, level)
      }
    }
  }
}

/* A road's lights are faint ones, so any cloud that dims a town by a step puts them out. */
function roads({ s, buf, half, halfY, clouds }: TownFrame, { roads: at, under, places }: TownSites, cp: number, sp: number): void {
  const { R, viewCt: ct, viewSt: st } = s
  const every = Math.max(1, Math.ceil(ROAD_GAP_PX / (ROAD_STEP * R)))
  for (let k = 0; k < places.length; k++) {
    if (places[k] % every !== 0) {
      continue
    }
    const dx = at[3 * k]
    const dy = at[3 * k + 1]
    const dz = at[3 * k + 2]
    const qz = dx * sp + dz * cp
    const z = -dy * st + qz * ct
    if (z <= FACING_FROM) {
      continue
    }
    const u = dx * cp - dz * sp
    const v = dy * ct + qz * st
    if (s.ambient > 0 || u * s.lx + v * s.ly + z * s.lz <= LIGHTS_FULL) {
      if (veiled(clouds, s.cloudTurns, under[2 * k], under[2 * k + 1]) >= LIGHT.dim) {
        continue
      }
      light(buf, Math.round(half + u * R - 0.5), Math.round(halfY - v * R - 0.5), ROAD_INK, true)
    }
  }
}
