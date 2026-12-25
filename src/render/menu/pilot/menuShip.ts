import { bayer } from '../../dither'
import type { Framebuffer } from '../../framebuffer'
import { C } from '../../palette'
import { CABIN_GLOW, FLAME_GLOW, FLAME_INKS, NOZZLES, SHIP_RAMPS, type ShipRamp } from './menuShip.constants'

interface Hit {
  ramp: ShipRamp
  nu: number
  nv: number
  nz: number
}

const hit: Hit = { ramp: SHIP_RAMPS.shell, nu: 0, nv: 0, nz: 1 }

function put(ramp: ShipRamp, nu: number, nv: number, nz: number): boolean {
  hit.ramp = ramp
  hit.nu = nu
  hit.nv = nv
  hit.nz = nz
  return true
}

function egg(u: number, v: number, cu: number, cv: number, ru: number, rv: number, ramp: ShipRamp): boolean {
  const a = (u - cu) / ru
  const b = (v - cv) / rv
  const d = a * a + b * b
  return d <= 1 && put(ramp, a * 0.8, b, Math.sqrt(1 - d) + 0.12)
}

/* What of her stands at a place of her deck: u runs to the nose, v to her right side. */
function deck(u: number, v: number): boolean {
  return egg(u, v, 0.36, 0, 0.25, 0.19, SHIP_RAMPS.glass) || hull(u, v) || arms(u, v)
}

function hull(u: number, v: number): boolean {
  const { shell, rust, dark } = SHIP_RAMPS
  const w = u > 0.98 || u < -0.86 ? 0 : 0.4 * Math.pow(1 - Math.pow(Math.abs((u - 0.02) / (u > 0.02 ? 0.97 : 0.9)), 2.3), 0.62)
  if (Math.abs(v) >= w) {
    return false
  }
  const b = v / w
  const band = Math.abs(u + 0.5) < 0.045 || (Math.abs(u - 0.02) < 0.03 && v > 0.02) || u < -0.74
  const ramp = band ? dark : u > -0.42 && u < 0.02 && v > 0.06 ? rust : shell
  return put(ramp, u > 0.4 ? (u - 0.4) * 1.1 : u < -0.6 ? (u + 0.6) * 1.6 : 0, b * 0.95, Math.sqrt(Math.max(0, 1 - b * b)) + 0.1)
}

/* Her two engine pods and what holds them. */
function arms(u: number, v: number): boolean {
  const { pod, rust, dark } = SHIP_RAMPS
  if (egg(u, v, -0.36, -0.62, 0.42, 0.145, u < -0.66 ? dark : pod) || egg(u, v, -0.42, 0.62, 0.34, 0.145, u < -0.66 ? dark : rust)) {
    return true
  }
  if (v < 0 && v > -0.6 && u < 0.1 + v * 0.62 && u > -0.52 + v * 0.14) {
    return put(pod, 0.1, -0.25, 0.75)
  }
  return v > 0 && v < 0.6 && (Math.abs(u + 0.3) < 0.06 || Math.abs(u + 0.55) < 0.045) && put(dark, 0, 0.2, 0.9)
}

export interface MenuShipPose {
  x: number
  y: number
  heading: number
  /* Her length, and the screen angle her light comes from. */
  length: number
  light: number
  /* 0 to 1: how hard her engines burn. */
  burn: number
  time: number
}

export function drawMenuShip(fb: Framebuffer, p: MenuShipPose): void {
  const half = p.length / 2
  const reach = Math.ceil(half * 1.12) + 2
  const c = Math.cos(p.heading)
  const s = Math.sin(p.heading)
  const lc = Math.cos(p.light - p.heading)
  const ln = Math.sin(p.light - p.heading)
  const x0 = Math.round(p.x)
  const y0 = Math.round(p.y)
  const on = (i: number, j: number): boolean => deck((i * c + j * s) / half, (-i * s + j * c) / half)
  drawFlames(fb, p, x0, y0, half, c, s)
  for (let j = -reach; j <= reach; j++) {
    for (let i = -reach; i <= reach; i++) {
      if (on(i, j)) {
        const k = (hit.nu * lc + hit.nv * ln) * 0.72 + hit.nz * 0.5 + 0.02
        fb.set(x0 + i, y0 + j, hit.ramp[Math.max(0, Math.min(4, Math.floor(k * 4.2 + 0.25 + bayer(i & 3, j & 3) * 0.55)))])
      } else if (on(i - 1, j) || on(i + 1, j) || on(i, j - 1) || on(i, j + 1)) {
        fb.set(x0 + i, y0 + j, C.void)
      }
    }
  }
  fb.emit(x0 + 0.36 * c * half, y0 + 0.36 * s * half, C.ice, CABIN_GLOW)
}

function drawFlames(fb: Framebuffer, p: MenuShipPose, x0: number, y0: number, half: number, c: number, s: number): void {
  NOZZLES.forEach((n, i) => {
    const x = x0 + (n.u * c - n.v * s) * half
    const y = y0 + (n.u * s + n.v * c) * half
    const long = half * (0.35 + 1.5 * p.burn) * n.k * (0.94 + 0.06 * Math.sin(p.time * 5 + i * 2))
    const wide = Math.max(0.6, half * 0.14 * n.k)
    for (let k = 0; k <= long; k += 0.7) {
      const f = k / Math.max(1, long)
      const w = wide * Math.pow(1 - f, 0.7)
      for (let a = -w; a <= w; a += 0.7) {
        const px = x - c * k - s * a
        const py = y - s * k + c * a
        const cool = f * 1.1 + (Math.abs(a) / (w + 0.01)) * 0.35
        const ink = FLAME_INKS[Math.min(FLAME_INKS.length - 1, Math.floor(cool * FLAME_INKS.length))]
        fb.set(px, py, ink)
        fb.emit(px, py, ink, FLAME_GLOW * (1 - f))
      }
    }
  })
}
