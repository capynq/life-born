import { hash32 } from '../sim/rng'
import { fillInk, routeInk } from './civInk'
import { bayer } from './dither'
import type { Framebuffer } from './framebuffer'
import {
  SHELL_BACK,
  SHELL_DERELICT,
  SHELL_DERELICT_FAR,
  SHELL_DERELICT_NEAR,
  SHELL_DOT_PX,
  SHELL_DRIFT,
  SHELL_FRONT,
  SHELL_MAX_DOTS,
  SHELL_PIECES,
  SHELL_RINGS,
  SHELL_SCATTER_PX,
  SHELL_SEGMENTS,
  SHELL_TILT,
  SHELL_TURN,
  SHELL_WHOLE,
} from './swarmShell.constants'

const TAU = 2 * Math.PI
const UNIT = 1 / 4294967296

/* One swarm's shell as the system view draws it: its share (0 to 1), the builder's hue (-1 for a derelict), a seed that fixes its circles, and the civ clock's seconds it has turned. */
export interface ShellLook {
  swarm: number
  hue: number
  seed: number
  spin: number
}

interface Arc {
  from: number
  span: number
  lift: number
}

const arcs: Arc[] = []

function arcsOf(look: ShellLook, ring: number, turn: number): Arc[] {
  arcs.length = 0
  const share = Math.min(1, look.swarm)
  const sector = TAU / SHELL_SEGMENTS
  if (look.hue >= 0) {
    if (share >= SHELL_WHOLE) {
      arcs.push({ from: turn, span: TAU, lift: 0 })
      return arcs
    }
    for (let j = 0; j < SHELL_SEGMENTS; j++) {
      arcs.push({ from: turn + j * sector, span: sector * share, lift: 0 })
    }
    return arcs
  }
  const piece = (sector * share) / SHELL_PIECES
  for (let j = 0; j < SHELL_SEGMENTS; j++) {
    for (let q = 0; q < SHELL_PIECES; q++) {
      const h = hash32(look.seed ^ (ring * 977 + j * 31 + q), 0x5ea7)
      const drift = SHELL_DRIFT * ((h & 1023) / 1023 - 0.5) * 2 * look.spin
      const lift = SHELL_SCATTER_PX * (((h >>> 10) & 1023) / 1023 - 0.5) * 2
      arcs.push({ from: turn + j * sector + q * piece * 1.25 + drift, span: piece * 0.8, lift })
    }
  }
  return arcs
}

/* The collector shell round a star at (cx, cy), radius `r` px: SHELL_RINGS tilted great circles of one sphere, each a run of dotted arcs covering the swarm's share, turning on the civ clock; the near half denser than the far half. Writes palette pixels only (no glow: a swarm takes light away). */
export function drawSwarmShell(fb: Framebuffer, cx: number, cy: number, r: number, look: ShellLook, alpha: number): number {
  if (!(look.swarm > 0) || alpha <= 0 || r < 1) {
    return 0
  }
  if (cx + r < 0 || cx - r > fb.width || cy + r < 0 || cy - r > fb.height) {
    return 0
  }
  const derelict = look.hue < 0
  const near = derelict ? SHELL_DERELICT_NEAR : routeInk(look.hue)
  const far = derelict ? SHELL_DERELICT_FAR : fillInk(look.hue)
  const fade = derelict ? alpha * SHELL_DERELICT : alpha
  let dots = 0
  for (let k = 0; k < SHELL_RINGS; k++) {
    const h = hash32(look.seed, 0x5a7 + k)
    const node = (k / SHELL_RINGS) * Math.PI + ((h & 255) / 255 - 0.5) * 0.5
    const tilt = SHELL_TILT[0] + (SHELL_TILT[1] - SHELL_TILT[0]) * (((h >>> 8) & 1023) / 1023)
    const cosN = Math.cos(node)
    const sinN = Math.sin(node)
    const flat = Math.cos(tilt)
    const deep = Math.sin(tilt)
    const turn = hash32(look.seed, 0x77 + k) * UNIT * TAU + (k % 2 === 0 ? 1 : -1) * SHELL_TURN * look.spin
    for (const arc of arcsOf(look, k, turn)) {
      const rr = r + arc.lift
      const steps = Math.min(SHELL_MAX_DOTS, Math.ceil((arc.span * rr) / SHELL_DOT_PX))
      for (let s = 0; s <= steps; s++) {
        const t = arc.from + (arc.span * s) / Math.max(1, steps)
        const c = Math.cos(t)
        const sn = Math.sin(t)
        const u = rr * c
        const v = rr * sn * flat
        const x = Math.floor(cx + u * cosN - v * sinN)
        const y = Math.floor(cy + u * sinN + v * cosN)
        if (x < 0 || y < 0 || x >= fb.width || y >= fb.height) {
          continue
        }
        const front = sn * deep >= 0
        if (fade * (front ? SHELL_FRONT : SHELL_BACK) > bayer(x, y)) {
          fb.pixels[y * fb.width + x] = front ? near : far
          dots++
        }
      }
    }
  }
  return dots
}
