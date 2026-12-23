import { hash32 } from '../../sim/rng'
import { BAYER4 } from '../dither'
import { PALETTE_RGB } from '../palette'
import { TAU, unit } from '../relief/groundGrid'
import { VEIL_ZERO } from '../relief/cloud.constants'
import { BOLT, BOLT_INKS, BOLT_LIGHT, CELLS, SALT } from './living.constants'
import { facePixel, litAt, newSpot, spotInto, type LivingFrame } from './livingFrame'

/* A cloud that may flash, and how far about its middle, along and across. */
export interface Thunder {
  key: number
  lon: number
  lat: number
  wide: number
  tall: number
}

/* How bright the flash of a globe is just now, 0 for none, and which flash it is. */
export interface Bolt {
  level: number
  key: number
}

const NONE: Bolt = { level: 0, key: 0 }

/* Whether and how a globe flashes at a moment: from its seed and the clock alone. Never more than three times in any second (see BOLT). */
export function boltAt(seed: number, seconds: number): Bolt {
  const slot = Math.floor(seconds / BOLT.slotS)
  const span = Math.floor((slot * BOLT.slotS) / BOLT.spanS)
  const key = hash32(seed ^ SALT.bolt, slot)
  if (unit(seed ^ SALT.cell, span) > BOLT.restless || unit(key, 1) > BOLT.chance) {
    return NONE
  }
  const age = seconds - slot * BOLT.slotS - BOLT.jitter * unit(key, 2)
  return age < 0 || age > BOLT.lastS ? NONE : { level: (1 - age / BOLT.lastS) ** 1.2 * (0.7 + 0.4 * unit(key, 3)), key }
}

const spot = newSpot()

const partX = new Float32Array(BOLT.parts)
const partY = new Float32Array(BOLT.parts)
const partR = new Float32Array(BOLT.parts)

/* One flash inside a cloud, at a place of the ground: a few patches of light run together, brightest in the first, in the cloud's own greys, white nowhere, with a little cold light about them. */
export function drawBolt(f: LivingFrame, lon: number, lat: number, bolt: Bolt): void {
  const { s, fb } = f
  spotInto(spot, s, lon, lat)
  if (spot.z < 0.12 || litAt(s, spot) > BOLT.night) {
    return
  }
  const { u, v, z } = spot
  const r = Math.min(BOLT.mostPx, Math.max(0.8, s.R * (BOLT.from + BOLT.more * unit(bolt.key, 4))))
  const cx = f.half + u * s.R - 0.5
  const cy = f.halfY - v * s.R - 0.5
  for (let k = 0; k < BOLT.parts; k++) {
    const way = unit(bolt.key, 10 + k) * TAU
    const out = k === 0 ? 0 : r * BOLT.apart * (0.6 + 0.4 * unit(bolt.key, 20 + k))
    partX[k] = Math.cos(way) * out
    /* Flattened toward the limb, as the cloud is. */
    partY[k] = Math.sin(way) * out * (0.5 + 0.5 * z)
    partR[k] = r * (k === 0 ? 0.75 : 0.35 + 0.3 * unit(bolt.key, 30 + k))
  }
  const [red, green, blue] = BOLT_LIGHT
  for (let py = Math.floor(cy - r); py <= cy + r; py++) {
    for (let px = Math.floor(cx - r); px <= cx + r; px++) {
      let here = 0
      for (let k = 0; k < BOLT.parts; k++) {
        const d2 = ((px - cx - partX[k]) ** 2 + (py - cy - partY[k]) ** 2) / partR[k] ** 2
        here = Math.max(here, 1 - d2)
      }
      here *= bolt.level
      const o = here <= 0 ? -1 : facePixel(f, px, py, u, v, z)
      if (o < 0) {
        continue
      }
      const step = Math.min(BOLT_INKS.length, Math.floor(here * BOLT_INKS.length + BAYER4[((py & 3) << 2) | (px & 3)])) - 1
      if (step >= 0 && dimmer(fb.pixels[o], BOLT_INKS[step])) {
        fb.pixels[o] = BOLT_INKS[step]
      }
      const e = o * 3
      const glow = here * BOLT.glow
      fb.emissive[e] += red * glow
      fb.emissive[e + 1] += green * glow
      fb.emissive[e + 2] += blue * glow
    }
  }
}

function dimmer(a: number, b: number): boolean {
  return PALETTE_RGB[a * 3 + 1] < PALETTE_RGB[b * 3 + 1]
}

/* Where thunderclouds may stand, on the map of the clouds: none so near another that the two would look like one. */
export function cellsOf(seed: number): Thunder[] {
  const out: Thunder[] = []
  for (let k = 0; k < CELLS.count * 3 && out.length < CELLS.count; k++) {
    const lat = CELLS.within * (2 * unit(seed ^ SALT.cell, 2 * k) - 1) * unit(seed ^ SALT.cell, 7000 + k) ** 0.4
    const lon = unit(seed ^ SALT.cell, 2 * k + 1) * TAU - Math.PI
    if (out.every((o) => angleBetween(o.lon, o.lat, lon, lat) > CELLS.apart)) {
      out.push({ key: hash32(seed ^ SALT.cell, 9000 + k), lon, lat, wide: 0, tall: 0 })
    }
  }
  return out
}

export function angleBetween(lonA: number, latA: number, lonB: number, latB: number): number {
  return Math.acos(Math.min(1, Math.max(-1, Math.sin(latA) * Math.sin(latB) + Math.cos(latA) * Math.cos(latB) * Math.cos(lonA - lonB))))
}

const place = { lon: 0, lat: 0 }

/* Where in its cloud a flash is: each time somewhere else about its middle. */
function placeInto(cloud: Thunder, bolt: Bolt): typeof place {
  const way = unit(bolt.key, 6) * TAU
  const out = 0.2 + 0.4 * unit(bolt.key, 7)
  place.lon = cloud.lon + (Math.cos(way) * out * cloud.wide) / Math.cos(cloud.lat)
  place.lat = cloud.lat + Math.sin(way) * out * cloud.tall
  return place
}

/* The thunderclouds of the open sky, where they stand over the ground just now: those the clouds over them are thick enough for, away from the storms. */
export function cellsNow(f: LivingFrame, cells: readonly Thunder[], storms: readonly Thunder[]): Thunder[] {
  const veil = f.clouds?.shown === null ? undefined : f.clouds?.veil
  if (veil === undefined || veil.width === 0) {
    return []
  }
  const { width, texels } = veil
  const turn = f.s.cloudTurns
  return cells
    .filter((cell) => (texels[Math.floor((0.5 - cell.lat / Math.PI) * (width >> 1)) * width + Math.floor((cell.lon / TAU + 0.5) * width)] & 255) - VEIL_ZERO >= CELLS.thick)
    .map((cell) => ({ ...cell, lon: cell.lon - turn * TAU }))
    .filter((cell) => storms.every((o) => angleBetween(o.lon, o.lat, cell.lon, cell.lat) > o.wide + CELLS.apart))
}

/* The lightning of one globe: a single flash at a time, in one of its thunderclouds by night and in view. The cloud is chosen when the flash begins and kept for all of it, so that none begins twice. */
export class Lightning {
  private flash = 0
  private cloud = 0

  /* The flash just now and its cloud, if there is one; `clouds` is asked for only when there may be. */
  at(f: LivingFrame, seed: number, clouds: () => readonly Thunder[]): { bolt: Bolt; cloud: Thunder } | null {
    const bolt = boltAt(seed, f.seconds)
    if (bolt.level <= 0) {
      return null
    }
    const inView = clouds().filter((cloud) => {
      const { lon, lat } = placeInto(cloud, bolt)
      spotInto(spot, f.s, lon, lat)
      return spot.z >= 0.12 && litAt(f.s, spot) <= BOLT.night
    })
    if (this.flash !== bolt.key) {
      const rank = (cloud: Thunder): number => unit(hash32(bolt.key, cloud.key), 5)
      this.flash = bolt.key
      this.cloud = inView.reduce<Thunder | null>((best, cloud) => (best === null || rank(cloud) > rank(best) ? cloud : best), null)?.key ?? 0
    }
    const cloud = inView.find((o) => o.key === this.cloud)
    return cloud === undefined ? null : { bolt, cloud }
  }

  draw(f: LivingFrame, seed: number, clouds: () => readonly Thunder[]): void {
    const now = this.at(f, seed, clouds)
    if (now !== null) {
      const { lon, lat } = placeInto(now.cloud, now.bolt)
      drawBolt(f, lon, lat, now.bolt)
    }
  }
}
