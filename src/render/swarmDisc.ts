import { hash32 } from '../sim/rng'
import type { StarSurfaceLook } from './closeStarLook'
import { bayer } from './dither'
import type { Framebuffer } from './framebuffer'
import {
  DARK_FACE,
  DARK_FROM,
  DARK_PRICK_BLINK,
  DARK_PRICK_GLOW,
  DARK_PRICK_INKS,
  DARK_PRICKS,
  DARK_RIM,
  DARK_RIM_GLOW,
  DARK_RIM_INKS,
  DARK_SHADE,
  DARK_SHADE_DENSITY,
  DISC_DIM,
  DISC_FULL,
  DISC_TEMP_K,
  TRANSIT_INK,
  TRANSIT_LANES,
  TRANSIT_MAX,
  TRANSIT_OFFSET,
  TRANSIT_SPEED,
  TRANSIT_TILT,
  TRANSIT_WIDE_R,
  VEIL,
} from './swarmDisc.constants'

const UNIT = 1 / 4294967296

/* A swarmed star close up: its share caught (0 to 1), its seed and the civ clock's seconds. */
export interface DiscSwarm {
  swarm: number
  seed: number
  spin: number
}

export function isDarkSphere(swarm: number): boolean {
  return swarm >= DARK_FROM
}

/* The disc's look under a swarm: dimmer and redder by the share caught; the surface map is untouched, so nothing is rebuilt. */
export function swarmSurface(look: StarSurfaceLook, swarm: number): StarSurfaceLook {
  if (!(swarm > 0)) {
    return look
  }
  const t = Math.min(1, swarm / DISC_FULL)
  return { ...look, tempK: look.tempK + (DISC_TEMP_K - look.tempK) * t, level: (look.level ?? 1) * (1 - DISC_DIM * t) }
}

/* The swarm's screen over the disc: a share of its pixels dark, in the scene's ordered dither, so the disc reads dimmer as a whole. */
export function drawVeil(fb: Framebuffer, cx: number, cy: number, R: number, s: DiscSwarm): void {
  const veil = VEIL * Math.min(1, s.swarm / DISC_FULL)
  const ox = Math.round(cx)
  const oy = Math.round(cy)
  const reach = Math.ceil(R)
  for (let j = -reach; j <= reach; j++) {
    for (let i = -reach; i <= reach; i++) {
      if ((i + 0.5) * (i + 0.5) + (j + 0.5) * (j + 0.5) < R * R && veil > bayer(ox + i, oy + j)) {
        fb.set(ox + i, oy + j, TRANSIT_INK)
      }
    }
  }
}

/* The collectors crossing the disc as dark specks, in a few orbit lanes (straight chords across the disc), evenly spaced along each and moving on the civ clock. */
export function drawTransits(fb: Framebuffer, cx: number, cy: number, R: number, s: DiscSwarm): void {
  const count = Math.round(Math.min(1, s.swarm) * TRANSIT_MAX)
  const perLane = Math.ceil(count / TRANSIT_LANES)
  const wide = R >= TRANSIT_WIDE_R ? 2 : 1
  for (let lane = 0; lane < TRANSIT_LANES && lane * perLane < count; lane++) {
    const h = hash32(s.seed, 0x7a1 + lane)
    const angle = TRANSIT_TILT * ((((h >>> 10) & 1023) / 1023) * 2 - 1)
    const offset = TRANSIT_OFFSET * R * (((h & 1023) / 1023) * 2 - 1)
    const speed = (TRANSIT_SPEED[0] + (TRANSIT_SPEED[1] - TRANSIT_SPEED[0]) * (((h >>> 20) & 1023) / 1023)) * (lane % 2 === 0 ? 1 : -1)
    const ux = Math.cos(angle)
    const uy = Math.sin(angle)
    const span = 2.2 * R
    const gap = span / perLane
    const start = hash32(h, 3) * UNIT * span + speed * R * s.spin
    for (let k = 0; k < perLane && lane * perLane + k < count; k++) {
      const along = ((((start + k * gap) % span) + span) % span) - span / 2
      const x = cx + ux * along - uy * offset
      const y = cy + uy * along + ux * offset
      const dx = x - cx
      const dy = y - cy
      if (dx * dx + dy * dy >= (R - 1) * (R - 1)) {
        continue
      }
      for (let a = 0; a < wide; a++) {
        for (let b = 0; b < wide; b++) {
          fb.set(x + a, y + b, TRANSIT_INK)
        }
      }
    }
  }
}

/* A swarm at DARK_FROM or more: the star is a dark sphere with a red rim and pinpricks of leaked light. */
export function drawDarkSphere(fb: Framebuffer, cx: number, cy: number, R: number, s: DiscSwarm): void {
  const ox = Math.round(cx)
  const oy = Math.round(cy)
  const reach = Math.ceil(R)
  const pricks = DARK_PRICKS * Math.max(0.15, (1 - Math.min(1, s.swarm)) / (1 - DARK_FROM))
  const rimInks = DARK_RIM_INKS.length - 1
  for (let j = -reach; j <= reach; j++) {
    const y = oy + j
    if (y < 0 || y >= fb.height) {
      continue
    }
    for (let i = -reach; i <= reach; i++) {
      const x = ox + i
      const d = Math.hypot(i + 0.5, j + 0.5) / R
      if (d >= 1 || x < 0 || x >= fb.width) {
        continue
      }
      const o = y * fb.width + x
      const rim = 1 - (1 - d) / DARK_RIM
      if (rim > 0) {
        const level = rim * rimInks
        const step = Math.floor(level)
        const ink = DARK_RIM_INKS[Math.min(rimInks, level - step > bayer(x, y) ? step + 1 : step)]
        fb.pixels[o] = ink
        fb.emit(x, y, ink, DARK_RIM_GLOW * rim)
        continue
      }
      const h = hash32(hash32(s.seed, i), j) * UNIT
      if (h < pricks && ((hash32(s.seed ^ 0x51, i * 977 + j) * UNIT + s.spin * 0.3) % 1) > DARK_PRICK_BLINK) {
        const ink = DARK_PRICK_INKS[h < pricks / 2 ? 1 : 0]
        fb.pixels[o] = ink
        fb.emit(x, y, ink, DARK_PRICK_GLOW)
        continue
      }
      fb.pixels[o] = DARK_SHADE_DENSITY * (1 - d) > bayer(x, y) ? DARK_SHADE : DARK_FACE
    }
  }
}
