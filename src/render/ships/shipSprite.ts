import { C } from '../palette'
import type { Framebuffer } from '../framebuffer'
import { blueprintOf, nozzlesOf, type Part } from './blueprint'
import type { Family } from './family'
import { GLOW, ROLE, tonesOf } from './inks'
import { BURN_GLOW, ENGINES_MOST, FINS, FULL_SHADE_FROM, LAMP_GLOW, LEAST_PX, LIGHTS, MARKS, METALS, PURPOSES, SEAMS_FROM, SHAPE, SPRITES_KEPT, TURNS } from './ships.constants'

/* A ship's picture (LB-143): its plan cut to pixels at one length and one of TURNS headings, lit from the star's side, kept and used again. */
const TAU = 2 * Math.PI
const LENGTHS = 128
const HUES = 16
const CENTRE: readonly number[] = [0]

interface ShipSprite {
  half: number
  /* A palette index, or -1 for nothing. */
  ink: Int16Array
  /* The pixels with ink, and the clear ones beside them, which part a ship from the face it passes over. */
  on: Int32Array
  rim: Int32Array
  lamps: number[]
}

export type Clip = (px: number, py: number) => boolean

export interface ShipPose {
  x: number
  y: number
  heading: number
  len: number
  burn: number
  /* The bearing of the star. */
  light: number
  /* Outlined, over a world's face. */
  over: boolean
}

const plans = new Map<number, Part[]>()
const sprites = new Map<number, ShipSprite>()
const hit = { role: -1, across: 0, part: 0 }

/* Every plan and picture is let go, as when the universe changes. */
export function forgetShips(): void {
  plans.clear()
  sprites.clear()
}

const wrapped = (angle: number, steps: number): number => ((Math.round((angle / TAU) * steps) % steps) + steps) % steps

function planKey(f: Family, purpose: number): number {
  return (((f.body * FINS + f.fin) * MARKS + f.mark) * ENGINES_MOST + f.engines - 1) * PURPOSES + purpose
}

function planOf(f: Family, purpose: number): Part[] {
  const key = planKey(f, purpose)
  let plan = plans.get(key)
  if (plan === undefined) {
    plan = blueprintOf(f, purpose)
    plans.set(key, plan)
  }
  return plan
}

/* A part's half width at x, or -1 where it is not. */
function halfWidth(p: Part, x: number, least: number): number {
  const t = Math.min(1, Math.max(0, (x - p.x0) / Math.max(1e-6, p.x1 - p.x0)))
  if (p.shape === SHAPE.oval) {
    return p.w0 * Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2))
  }
  const w = p.shape === SHAPE.hex ? p.w0 * Math.min(1, 3 * t, 3 * (1 - t)) : p.w0 + (p.w1 - p.w0) * t
  return p.from > 0 && p.shape !== SHAPE.taper ? w : Math.max(w, least)
}

/* The top part of `plan` at (x, y), into hit: its role and where across it the point lies, -1 to 1. */
function partAt(plan: readonly Part[], x: number, y: number, least: number): boolean {
  for (let k = plan.length - 1; k >= 0; k--) {
    const p = plan[k]
    if (x < p.x0 - least * 0.4 || x > p.x1 + least * 0.4) {
      continue
    }
    if (p.shape === SHAPE.ring) {
      const along = ((x - (p.x0 + p.x1) / 2) / ((p.x1 - p.x0) / 2)) * p.w1
      const band = Math.max(p.w0, least)
      if (Math.abs(Math.hypot(along, y) - p.w1 + band / 2) > band / 2) {
        continue
      }
      hit.across = y / p.w1
    } else {
      const t = Math.min(1, Math.max(0, (x - p.x0) / Math.max(1e-6, p.x1 - p.x0)))
      const off = p.y === 0 ? y : Math.abs(y) - p.y - p.lean * t
      const w = halfWidth(p, x, least)
      if (w <= 0 || Math.abs(off) > w) {
        continue
      }
      hit.across = p.y === 0 || y >= 0 ? off / w : -off / w
    }
    hit.role = p.role
    hit.part = k
    return true
  }
  return false
}

function inked(ink: Int16Array, n: number, i: number, k: number): boolean {
  return (i > 0 && ink[k - 1] >= 0) || (i < n - 1 && ink[k + 1] >= 0) || (k >= n && ink[k - n] >= 0) || (k + n < ink.length && ink[k + n] >= 0)
}

function cut(f: Family, purpose: number, len: number, turn: number, sun: number): ShipSprite {
  const plan = planOf(f, purpose).filter((p) => len >= p.from)
  const half = Math.ceil(len * 0.62) + 1
  const n = 2 * half + 1
  const ink = new Int16Array(n * n).fill(-1)
  const part = new Int16Array(n * n).fill(-1)
  const lamps: number[] = []
  const hx = Math.cos((turn * TAU) / TURNS)
  const hy = Math.sin((turn * TAU) / TURNS)
  const light = (sun * TAU) / LIGHTS
  const across = Math.sin(light) * hx - Math.cos(light) * hy
  const least = 0.5 / len
  const lift = len >= FULL_SHADE_FROM ? 0.5 : 0.6
  for (let j = -half; j <= half; j++) {
    for (let i = -half; i <= half; i++) {
      const x = 0.5 - (i * hx + j * hy) / len
      if (x < -least || x > 1 + least || !partAt(plan, x, (j * hx - i * hy) / len, least)) {
        continue
      }
      const lit = lift + 0.5 * hit.across * across
      const at = (j + half) * n + i + half
      ink[at] = tonesOf(hit.role, f.metal, f.hue)[lit > 0.84 ? 0 : lit > 0.5 ? 1 : lit > 0.18 ? 2 : 3]
      part[at] = hit.part
      if (hit.role === ROLE.lamp) {
        lamps.push(at)
      }
    }
  }
  if (len >= SEAMS_FROM) {
    const seam = tonesOf(ROLE.hull, f.metal, f.hue)[3]
    for (let k = n; k < ink.length; k++) {
      if (part[k] >= 0 && part[k - n] >= 0 && part[k] !== part[k - n] && ink[k] === ink[k - n] && plan[part[k]].role === ROLE.hull) {
        ink[k] = seam
      }
    }
  }
  const on: number[] = []
  const rim: number[] = []
  for (let k = 0; k < ink.length; k++) {
    if (ink[k] >= 0) {
      on.push(k)
    } else if (inked(ink, n, k % n, k)) {
      rim.push(k)
    }
  }
  return { half, ink, on: Int32Array.from(on), rim: Int32Array.from(rim), lamps }
}

function spriteOf(f: Family, purpose: number, length: number, heading: number, light: number): ShipSprite {
  const len = Math.min(LENGTHS - 1, Math.max(LEAST_PX, Math.round(length)))
  const turn = wrapped(heading, TURNS)
  const sun = wrapped(light, LIGHTS)
  const key = ((((planKey(f, purpose) * METALS + f.metal) * LENGTHS + len) * TURNS + turn) * LIGHTS + sun) * HUES + f.hue
  let s = sprites.get(key)
  if (s === undefined) {
    s = cut(f, purpose, len, turn, sun)
    if (sprites.size >= SPRITES_KEPT) {
      sprites.delete(sprites.keys().next().value as number)
    }
  } else {
    sprites.delete(key)
  }
  sprites.set(key, s)
  return s
}

function drawBurn(fb: Framebuffer, f: Family, purpose: number, p: ShipPose, clip: Clip): number {
  const turn = (wrapped(p.heading, TURNS) * TAU) / TURNS
  const hx = Math.cos(turn)
  const hy = Math.sin(turn)
  const cx = Math.floor(p.x) + 0.5
  const cy = Math.floor(p.y) + 0.5
  const small = p.len < FULL_SHADE_FROM
  const plume = small ? 1 : Math.max(1, Math.round((1 + p.len / 7) * p.burn))
  const glow = GLOW[f.glow]
  let drawn = 0
  for (const y of small ? CENTRE : nozzlesOf(f, purpose)) {
    for (let k = 0; k <= plume; k++) {
      const back = p.len / 2 + 0.6 + k
      const px = Math.floor(cx - hx * back - hy * y * p.len)
      const py = Math.floor(cy - hy * back + hx * y * p.len)
      if (!clip(px, py)) {
        const ink = glow[Math.min(glow.length - 1, Math.floor((glow.length * k) / (plume + 1)))]
        fb.set(px, py, ink)
        fb.emit(px, py, ink, BURN_GLOW * p.burn)
        drawn++
      }
    }
  }
  return drawn
}

/* A people's ship with its middle at the pose, off every pixel `clip` keeps clear. Returns the pixels written. */
export function drawShip(fb: Framebuffer, f: Family, purpose: number, p: ShipPose, clip: Clip): number {
  const { half, ink, on, rim, lamps } = spriteOf(f, purpose, p.len, p.heading, p.light)
  const n = 2 * half + 1
  const ox = Math.floor(p.x) - half
  const oy = Math.floor(p.y) - half
  let drawn = 0
  for (let m = 0; m < on.length; m++) {
    const x = ox + (on[m] % n)
    const y = oy + Math.floor(on[m] / n)
    if (!clip(x, y)) {
      fb.set(x, y, ink[on[m]])
      drawn++
    }
  }
  for (let m = 0; p.over && m < rim.length; m++) {
    const x = ox + (rim[m] % n)
    const y = oy + Math.floor(rim[m] / n)
    if (!clip(x, y)) {
      fb.set(x, y, C.void)
      drawn++
    }
  }
  for (const k of lamps) {
    const x = ox + (k % n)
    const y = oy + Math.floor(k / n)
    if (!clip(x, y)) {
      fb.emit(x, y, C.starYellow, LAMP_GLOW)
    }
  }
  return p.burn > 0 ? drawn + drawBurn(fb, f, purpose, p, clip) : drawn
}
