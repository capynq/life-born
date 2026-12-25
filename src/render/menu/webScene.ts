import { hash32 } from '../../sim/rng'
import type { Framebuffer } from '../framebuffer'
import { GasLight } from './gasLight'
import type { ScenePose } from './menuTypes'
import { GALAXY_GLOW, GALAXY_INKS, WEB, WEB_FALL, WEB_INKS, WEB_LIGHT, WEB_TURN } from './webScene.constants'

const UNIT = 1 / 4294967296
const TAU = Math.PI * 2
const of = (k: number, n: number): number => hash32(k, WEB.seed + n) * UNIT
const spread = (k: number, n: number): number => of(k, n) + of(k, n + 1) + of(k, n + 2) - 1.5

interface Galaxy {
  x: number
  y: number
  z: number
  size: number
  hue: number
  /* Two directions that span its disc. */
  a: readonly [number, number, number]
  b: readonly [number, number, number]
  arms: number
  wind: number
}

function knots(): Float32Array {
  const out = new Float32Array(WEB.knots * 3)
  let n = 0
  for (let k = 0; n < WEB.knots; k++) {
    const x = of(k, 1) * 2 - 1
    const y = of(k, 2) * 2 - 1
    const z = of(k, 3) * 2 - 1
    let clear = x * x + y * y + z * z < 1.35
    for (let m = 0; m < n && clear; m++) {
      clear = Math.hypot(out[m * 3] - x, out[m * 3 + 1] - y, out[m * 3 + 2] - z) > 0.2
    }
    if (clear) {
      out.set([x, y, z], n++ * 3)
    }
  }
  return out
}

function threads(at: Float32Array): [number, number][] {
  const out: [number, number][] = []
  for (let k = 0; k < WEB.knots; k++) {
    const near = Array.from({ length: WEB.knots }, (_, m) => m)
      .filter((m) => m !== k)
      .map((m) => ({ m, d: Math.hypot(at[m * 3] - at[k * 3], at[m * 3 + 1] - at[k * 3 + 1], at[m * 3 + 2] - at[k * 3 + 2]) }))
      .sort((p, q) => p.d - q.d)
      .slice(0, WEB.threads)
    for (const { m } of near) {
      if (!out.some(([p, q]) => (p === k && q === m) || (p === m && q === k))) {
        out.push([k, m])
      }
    }
  }
  return out
}

/* A small card is a window onto a part of the web, not a small web: the threads keep their width. */
const spanOf = (p: ScenePose): number => WEB_TURN.least + WEB_TURN.grow * Math.hypot(p.w, p.h)

/* A place on a thread: thin in its middle, gathered at both ends, sagging a little to one side. */
function onThread(at: Float32Array, thread: readonly [number, number], key: number, loose: number): [number, number, number] {
  const [p, q] = thread
  const u = of(key, 10)
  const f = u < 0.5 ? Math.pow(2 * u, 1.35) / 2 : 1 - Math.pow(2 - 2 * u, 1.35) / 2
  const sag = Math.sin(f * Math.PI) * 0.09
  const id = p * WEB.knots + q
  const wide = loose * (0.4 + 1.5 * Math.pow(Math.abs(2 * f - 1), 4))
  return [0, 1, 2].map((c) => at[p * 3 + c] + (at[q * 3 + c] - at[p * 3 + c]) * f + (of(id, 20 + c) * 2 - 1) * sag + spread(key, 30 + c * 3) * wide) as [number, number, number]
}

/* The Explore card: the web of gas with its galaxies, turning slowly. When it is chosen it all runs back into the point it came from. */
export class WebScene {
  private readonly gas: Float32Array
  private readonly galaxies: Galaxy[]
  private readonly light = new GasLight()
  private turn = 0.13
  private last = 0

  constructor() {
    const at = knots()
    const ways = threads(at)
    this.gas = new Float32Array(ways.length * WEB.pointsPerThread * 3)
    for (let k = 0; k < this.gas.length / 3; k++) {
      this.gas.set(onThread(at, ways[Math.floor(k / WEB.pointsPerThread)], k, WEB.loose), k * 3)
    }
    this.galaxies = Array.from({ length: WEB.galaxies }, (_, k) => {
      const place = k < WEB.knots * 0.6 ? [at[k * 3], at[k * 3 + 1], at[k * 3 + 2]] : onThread(at, ways[(k * 7) % ways.length], 90000 + k, 0.02)
      const tip = Math.acos(of(k, 51) * 2 - 1)
      const spin = of(k, 52) * TAU
      return {
        x: place[0], y: place[1], z: place[2],
        size: 0.013 + 0.06 * Math.pow(of(k, 53), 4),
        hue: Math.floor(of(k, 54) * 4),
        a: [Math.cos(spin), 0, Math.sin(spin)],
        b: [-Math.sin(spin) * Math.cos(tip), Math.sin(tip), Math.cos(spin) * Math.cos(tip)],
        arms: of(k, 55) < 0.8 ? 2 : 3,
        wind: of(k, 56) < 0.5 ? 3.2 : -3.2,
      }
    })
  }

  /* `fall` 0 to 1: how far all of it has fallen back into the middle. */
  draw(fb: Framebuffer, p: ScenePose, fall = 0): void {
    const dt = Math.max(0, Math.min(0.1, p.time - this.last))
    this.last = p.time
    this.turn += dt * (WEB_TURN.rest + (WEB_TURN.wake - WEB_TURN.rest) * p.wake)
    const angle = this.turn * TAU
    const cosT = Math.cos(angle)
    const sinT = Math.sin(angle)
    const cosP = Math.cos(WEB_TURN.pitch)
    const sinP = Math.sin(WEB_TURN.pitch)
    const { eye } = WEB_TURN
    const scale = spanOf(p) * 0.5 * WEB_TURN.size * eye
    const left = Math.pow(1 - fall, 1.6)
    const swirl = fall * fall * 5
    const cosS = Math.cos(swirl)
    const sinS = Math.sin(swirl)
    const spot = { x: 0, y: 0, near: 0 }
    const place = (x: number, y: number, z: number): boolean => {
      const rx = x * cosT + z * sinT
      const rz = -x * sinT + z * cosT
      const ry = y * cosP - rz * sinP
      const depth = eye + y * sinP + rz * cosP
      const k = (scale * left) / depth
      spot.x = p.cx + (rx * cosS - ry * sinS) * k
      spot.y = p.cy + (rx * sinS + ry * cosS) * k
      spot.near = eye / depth
      return depth > 0.4
    }
    this.drawGas(fb, p, place, spot, fall)
    this.drawGalaxies(fb, p, place, spot, scale * left, fall)
  }

  private drawGas(fb: Framebuffer, p: ScenePose, place: (x: number, y: number, z: number) => boolean, spot: { x: number; y: number; near: number }, fall: number): void {
    const { light, gas } = this
    light.begin(fb.width, fb.height)
    /* A wider picture spreads the same gas thinner: each point then carries more of it. */
    const left = Math.max(0, Math.min(1, (WEB_FALL.gone - fall) / (WEB_FALL.gone - WEB_FALL.fades)))
    const weight = (spanOf(p) / 280) ** 1.5 * (1 - 0.75 * fall) * left * left
    for (let k = 0; k < gas.length; k += 3) {
      if (place(gas[k], gas[k + 1], gas[k + 2])) {
        light.add(spot.x, spot.y, weight * spot.near * spot.near)
      }
    }
    const full = WEB_LIGHT.full * (WEB_FALL.full / WEB_LIGHT.full) ** fall
    light.paint(fb, p, { ...WEB_LIGHT, full, most: WEB_LIGHT.most + (WEB_FALL.most - WEB_LIGHT.most) * fall, inks: WEB_INKS, gain: WEB_LIGHT.gain + WEB_LIGHT.wake * p.wake })
  }

  private drawGalaxies(fb: Framebuffer, p: ScenePose, place: (x: number, y: number, z: number) => boolean, spot: { x: number; y: number; near: number }, scale: number, fall: number): void {
    if (fall >= WEB_FALL.gone) {
      return
    }
    const dim = 1 - 0.8 * fall
    this.galaxies.forEach((g, k) => {
      if (!place(g.x, g.y, g.z)) {
        return
      }
      const across = (g.size * scale) / (WEB_TURN.eye / spot.near)
      const seen = Math.min(WEB.starsPerGalaxy, Math.ceil(across * across * 2.6))
      for (let s = seen - 1; s >= 0; s--) {
        const r = Math.pow((s + 0.5) / WEB.starsPerGalaxy, 0.72)
        const on = Math.floor(of(k * 64 + s, 60) * g.arms)
        const angle = (on / g.arms) * TAU + Math.log(r + 0.12) * g.wind + (of(k * 64 + s, 61) - 0.5) * 0.7 - p.time * 0.05 * Math.sign(g.wind)
        const c = Math.cos(angle) * r * g.size
        const d = Math.sin(angle) * r * g.size
        if (!place(g.x + g.a[0] * c + g.b[0] * d, g.y + g.a[1] * c + g.b[1] * d, g.z + g.a[2] * c + g.b[2] * d)) {
          continue
        }
        const inks = r < 0.24 ? GALAXY_INKS.core : r < 0.72 ? GALAXY_INKS.arm : GALAXY_INKS.rim
        fb.set(spot.x, spot.y, inks[g.hue])
        fb.emit(spot.x, spot.y, inks[g.hue], (r < 0.24 ? GALAXY_GLOW.core : GALAXY_GLOW.arm) * dim)
      }
      place(g.x, g.y, g.z)
      fb.set(spot.x, spot.y, GALAXY_INKS.core[g.hue])
      fb.emit(spot.x, spot.y, GALAXY_INKS.core[g.hue], GALAXY_GLOW.core * dim)
    })
  }
}
