import { BakedTable } from './bakedTable'
import type { Framebuffer } from './framebuffer'
import { COS_T, POLE_LEAN, poleOf, SIN_T, toScreen, type NsFrame, type Vec } from './neutronFrame'
import { BEAM_LIGHT } from './remnant.constants'
import { band, litAt, overStrip, SIN, sinTurn, TAU, thr, TURN } from './remnantPaint'

/* The light of a pulsar. A beam is a true cone in space: its length and width on the screen follow where it points, and slow rings of light run out along it. A star that turns far too fast to follow fills two hollow cones instead, bright on their walls; both cones are one table of the walls each line of sight crosses, baked once in units of their length and sampled at any size and angle. */

const SPREAD = 0.16
const ROOT = { perR: 0.22, min: 0.35 }
const FACING = 0.22
const CONE = { cut: 0.12, span: 0.24, flat: 0.42, heart: 0.75, wave: 0.3, emit: 0.3 }
const FAN = { cut: 0.1, span: 0.42, base: 0.32, arm: 0.5, limb: 0.85, turns: 4, armLength: 0.42, back: 0.8, emit: 0.16 }
const MAX_LENGTH = 640
const HEART_STEPS = 64
const reachFall = new Float32Array(MAX_LENGTH + 1)
const reachWave = new Float32Array(MAX_LENGTH + 1)
const HEART = Float32Array.from({ length: HEART_STEPS + 1 }, (_, k) => Math.pow(1 - k / HEART_STEPS, 1.2))

const pointed: Vec = [0, 0, 0]

function drawCone(fb: Framebuffer, f: NsFrame, d: Vec, length: number, strength: number): void {
  const p = Math.hypot(d[0], d[1])
  const facing = Math.max(FACING, p)
  const root = Math.max(ROOT.min, f.R * ROOT.perR)
  const to = Math.min(MAX_LENGTH, length * facing)
  const count = Math.ceil(to)
  for (let k = 0; k <= count; k++) {
    const z = (k + 0.5) / facing
    reachFall[k] = strength * Math.pow(Math.max(0, 1 - z / length), 0.8)
    reachWave[k] = CONE.wave * (0.5 + 0.5 * sinTurn((z / Math.max(6, length / 7) - f.t * 6) * TURN))
  }
  const skip = f.R * 0.7 * (f.R * 0.7)
  overStrip(fb, { cx: f.cx, cy: f.cy, ux: p > 0 ? d[0] / p : 1, uy: p > 0 ? d[1] / p : 0, from: 0, to, half: root + length * SPREAD + 0.3 }, (o, x, y, along, across) => {
    const q = Math.abs(across) / (root + (along / facing) * SPREAD + 0.3)
    if (q >= 1 || along * along + across * across < skip) {
      return
    }
    const k = along | 0
    const v = reachFall[k] * (CONE.flat + CONE.heart * HEART[(q * HEART_STEPS) | 0] + reachWave[k] * (1 - q))
    if (v >= CONE.cut + CONE.span * thr(x, y)) {
      litAt(fb, o, band(BEAM_LIGHT, v * 0.95, x, y), CONE.emit * Math.min(1, v))
    }
  })
}

/* Both beams; the one that points away is drawn before the star, the other after it. */
export function drawBeams(fb: Framebuffer, f: NsFrame, length: number, strength: number, near: boolean): void {
  const [x, y, z] = poleOf(f)
  toScreen(f, x, y, z, pointed)
  if (pointed[2] > 0 !== near) {
    pointed[0] = -pointed[0]
    pointed[1] = -pointed[1]
  }
  drawCone(fb, f, pointed, length, strength * (near ? 1 : FAN.back))
}

const CELLS = 224
interface FanTable {
  /* Per cell and per side of the star (near, far): distance out along the wall (1 to 255, 0 for none), angle round the axis, and how edge-on the wall is. */
  out: Uint8Array[]
  angle: Uint8Array[]
  limb: Uint8Array[]
}

/* A line of sight at (x, y), in cone lengths, meets the double cone round the axis (0, -COS_T, SIN_T) where (P.a)^2 = cos^2(lean) |P|^2: a quadratic in depth. */
function* bakeFan(): Generator<void, FanTable> {
  const blank = (): Uint8Array[] => [new Uint8Array(CELLS * CELLS), new Uint8Array(CELLS * CELLS)]
  const made = { out: blank(), angle: blank(), limb: blank() }
  const c2 = Math.cos(POLE_LEAN) ** 2
  const A = SIN_T * SIN_T - c2
  for (let j = 0; j < CELLS; j++) {
    const y = ((j + 0.5) / CELLS) * 2 - 1
    const p = -COS_T * y
    for (let i = 0; i < CELLS; i++) {
      const x = ((i + 0.5) / CELLS) * 2 - 1
      const B = p * SIN_T
      const root = B * B - A * (p * p - c2 * (x * x + y * y))
      if (root < 0) {
        continue
      }
      for (const sign of [1, -1]) {
        const z = (-B + sign * Math.sqrt(root)) / A
        const r = Math.hypot(x, y, z)
        if (r >= 1 || r === 0) {
          continue
        }
        const up = p + SIN_T * z
        const flat = y * SIN_T + z * COS_T
        const angle = Math.atan2(flat, x)
        const side = Math.sign(up)
        const face = Math.cos(POLE_LEAN) * Math.sin(angle) * COS_T - Math.sin(POLE_LEAN) * side * SIN_T
        const k = z > 0 ? 0 : 1
        const o = j * CELLS + i
        made.out[k][o] = Math.max(1, Math.round(r * 255))
        made.angle[k][o] = Math.floor((((angle / TAU) % 1) + 1) * TURN) & (TURN - 1)
        made.limb[k][o] = Math.round(255 * (1 - Math.min(1, Math.abs(face))) ** 3)
      }
    }
    yield
  }
  return made
}

export const FAN_WALLS = new BakedTable(bakeFan)

const OUT_FALL = Float32Array.from({ length: 256 }, (_, k) => Math.pow(1 - k / 255, 0.8))

export function drawFan(fb: Framebuffer, f: NsFrame, length: number, strength: number, near: boolean): void {
  const table = FAN_WALLS.get()
  const side = near ? 0 : 1
  const [out, angle, limb] = [table.out[side], table.angle[side], table.limb[side]]
  const share = strength * (near ? 1 : FAN.back)
  const armFrom = (f.t * FAN.turns + 16.25) * TURN
  const armPer = TURN / (255 * FAN.armLength)
  const inner = Math.max(1, Math.floor(((f.R * 1.05) / length) * 255))
  const k = CELLS / 2 / length
  const c = f.cos * k
  const s = f.sin * k
  const x0 = Math.max(0, Math.floor(f.cx - length))
  const x1 = Math.min(fb.width - 1, Math.ceil(f.cx + length))
  for (let y = Math.max(0, Math.floor(f.cy - length)); y <= Math.min(fb.height - 1, f.cy + length); y++) {
    const dy = y + 0.5 - f.cy
    let u = (x0 + 0.5 - f.cx) * c + dy * s + CELLS / 2
    let v = -(x0 + 0.5 - f.cx) * s + dy * c + CELLS / 2
    for (let x = x0; x <= x1; x++, u += c, v -= s) {
      if (u < 0 || v < 0 || u >= CELLS || v >= CELLS) {
        continue
      }
      const o = (v | 0) * CELLS + (u | 0)
      const z = out[o]
      if (z < inner) {
        continue
      }
      const arm = 0.5 + 0.5 * SIN[(angle[o] * 2 + armFrom - z * armPer) & (TURN - 1)]
      const light = share * OUT_FALL[z] * (FAN.base + FAN.arm * arm * arm + (FAN.limb * limb[o]) / 255)
      if (light >= FAN.cut + FAN.span * thr(x, y)) {
        litAt(fb, y * fb.width + x, band(BEAM_LIGHT, light * 0.95, x, y), FAN.emit * light)
      }
    }
  }
}
