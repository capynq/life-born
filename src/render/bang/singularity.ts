import { hash32 } from '../../sim/rng'
import { clamp01, smoothstep } from '../bangFx'
import { bayer } from '../dither'
import type { Framebuffer } from '../framebuffer'
import { C } from '../palette'
import { emitDisc } from '../raster'
import { CALM_RATE, CORONA, MOTE_INKS, MOTES, POINT, POINT_GLOW, POINT_INKS, PULL, PULL_INKS } from './singularity.constants'
import { FIELD_TILE } from './bangTiles.constants'

export interface SingularityPose {
  x: number
  y: number
  /* Seconds of the waiting screen. */
  t: number
  /* 0 to 1: how far the drop has turned to the pointer, and where that is. */
  hover: number
  toX: number
  toY: number
  /* 0 waiting, 1 all drawn in. */
  gather: number
  calm: boolean
}

const TAU = Math.PI * 2
const UNIT = 1 / 4294967296
const MASK = FIELD_TILE - 1

const of = (k: number, n: number): number => hash32(k, 700 + n) * UNIT
const between = (range: readonly [number, number], f: number): number => range[0] + (range[1] - range[0]) * f

/* Everything already on the picture falls toward the point as streaks: call it with only the far sky drawn. */
export function pullSky(fb: Framebuffer, x: number, y: number, gather: number): void {
  if (gather <= 0) {
    return
  }
  const { width, height, pixels } = fb
  const fallen: number[] = []
  for (let o = 0; o < pixels.length; o++) {
    if (pixels[o] !== C.void) {
      fallen.push(o, pixels[o])
      pixels[o] = C.void
    }
  }
  const pull = PULL.reach * Math.pow(gather, PULL.power)
  const streak = PULL.streak * Math.pow(gather, PULL.power - 1)
  for (let k = 0; k < fallen.length; k += 2) {
    const dx = (fallen[k] % width) - x
    const dy = Math.floor(fallen[k] / width) - y
    const r = Math.max(1, Math.hypot(dx, dy))
    const left = r - pull * (0.75 + 0.5 * of(fallen[k], 1))
    const tail = Math.round(streak * (0.4 + of(fallen[k], 2)))
    for (let s = 0; s <= tail; s++) {
      const at = left + s
      if (at < 1 || at > r) {
        continue
      }
      const px = Math.round(x + (dx / r) * at)
      const py = Math.round(y + (dy / r) * at)
      if (px >= 0 && py >= 0 && px < width && py < height && 1 - s / (tail + 1) > bayer(px, py)) {
        pixels[py * width + px] = at < PULL.brightIn * gather ? PULL_INKS[Math.min(PULL_INKS.length - 1, Math.floor((1 - at / (PULL.brightIn * gather)) * PULL_INKS.length))] : fallen[k + 1]
      }
    }
  }
}

function drawMotes(fb: Framebuffer, p: SingularityPose, t: number): void {
  const rush = 1 + PULL.moteRush * p.gather
  for (let k = 0; k < MOTES.count; k++) {
    const life = between(MOTES.lifeS, of(k, 1))
    const clock = t / life + of(k, 2) + (p.calm ? 0 : p.gather * p.gather * 0.8)
    const born = Math.floor(clock)
    const age = clock - born
    const key = k + born * MOTES.count
    const from = between(MOTES.from, of(key, 3))
    const start = TAU * of(key, 4)
    const turns = between(MOTES.turns, of(key, 5)) * TAU
    for (let s = 0; s < MOTES.tail; s++) {
      const at = age - s * MOTES.tailStep * rush
      if (at <= 0) {
        break
      }
      const r = MOTES.end + (from - MOTES.end) * (1 - Math.pow(at, MOTES.fall))
      const angle = start + turns * Math.pow(at, MOTES.spin)
      const near = 1 - (r - MOTES.end) / (from - MOTES.end)
      const bright = smoothstep(0, 0.25, at) * (0.25 + 0.75 * near) * (1 - s / MOTES.tail) * (1 - smoothstep(PULL.dimFrom, 1, p.gather))
      const px = Math.round(p.x + Math.cos(angle) * r)
      const py = Math.round(p.y + Math.sin(angle) * r)
      const ink = Math.floor(bright * MOTE_INKS.length)
      if (bright > 0.12 && ink >= 0) {
        fb.set(px, py, MOTE_INKS[Math.min(MOTE_INKS.length - 1, ink)])
      }
    }
  }
}

/* With no smooth field yet the drop has no tongues. */
export function drawSingularityPoint(fb: Framebuffer, p: SingularityPose, smooth: Float32Array | null): void {
  const t = p.calm ? p.t * CALM_RATE : p.t
  drawMotes(fb, p, t)
  const [a, b, c] = POINT.breathRates
  const breath = (Math.sin(t * a * TAU) + Math.sin(t * b * TAU + 1.3) + Math.sin(t * c * TAU + 4)) / 3
  const shrink = 1 - smoothstep(0.1, 1, p.gather)
  const dark = 1 - smoothstep(PULL.dimFrom, 1, p.gather)
  const glow = POINT_GLOW.strength * (1 + POINT_GLOW.breath * breath + POINT_GLOW.hover * p.hover + PULL.swell * smoothstep(0, 0.5, p.gather)) * dark
  emitDisc(fb, p.x, p.y, POINT_GLOW.radius * (0.5 + 0.5 * shrink), C.starWhiteBlue, glow)
  if (shrink > 0.05) {
    corona(fb, p, t, breath, shrink, smooth)
  }
  if (dark > 0.05) {
    fb.set(Math.round(p.x), Math.round(p.y), dark > 0.5 ? C.white : C.starBlue)
  }
}

const smoothAt = (tile: Float32Array, u: number, v: number): number => tile[(Math.floor(v * FIELD_TILE) & MASK) * FIELD_TILE + (Math.floor(u * FIELD_TILE) & MASK)]

/* The core and its tongues, which flow inward and lean to the pointer. */
function corona(fb: Framebuffer, p: SingularityPose, t: number, breath: number, shrink: number, smooth: Float32Array | null): void {
  const core = (POINT.core + POINT.breath * breath + POINT.hover * p.hover) * shrink
  const span = CORONA.reach * (1 + (CORONA.hover - 1) * p.hover) * shrink
  const reach = Math.ceil(span * 2 + CORONA.lean * p.hover)
  const far = Math.max(1, Math.hypot(p.toX - p.x, p.toY - p.y))
  const lx = (p.toX - p.x) / far
  const ly = (p.toY - p.y) / far
  const cx = Math.round(p.x)
  const cy = Math.round(p.y)
  const flow = t * CORONA.flow
  const turn = t * CORONA.turn
  const last = POINT_INKS.length - 1
  for (let y = cy - reach; y <= cy + reach; y++) {
    for (let x = cx - reach; x <= cx + reach; x++) {
      const dx = x - p.x
      const dy = y - p.y
      const r = Math.max(0.5, Math.hypot(dx, dy))
      const ux = dx / r
      const uy = dy / r
      const lobe = smooth === null ? 0 : smoothAt(smooth, ux * 0.13 + turn, uy * 0.13 + 0.4)
      const inward = Math.log(r + 2) * CORONA.along + flow
      const tongue = smooth === null ? 0 : Math.pow(Math.max(0, 1 - Math.abs(smoothAt(smooth, ux * CORONA.tongues + inward, uy * CORONA.tongues - turn))), CORONA.power)
      const toward = Math.pow(Math.max(0, ux * lx + uy * ly), CORONA.leanSharp) * p.hover
      const end = span * (1 + CORONA.lobe * lobe) + CORONA.lean * toward
      const fall = clamp01(1 - (r - core) / Math.max(1, end - core))
      const near = CORONA.softHeat * clamp01(1 - (r - core) / (CORONA.soft * shrink))
      const heat = r <= core ? 1 : Math.max(near * near, fall * Math.min(1, tongue + 0.8 * toward * tongue + 0.25 * toward))
      const at = heat * last
      const i = Math.min(last - 1, Math.floor(at))
      const ink = at - i > bayer(x, y) ? i + 1 : i
      if (ink > 0) {
        fb.set(x, y, POINT_INKS[ink])
      }
    }
  }
}
