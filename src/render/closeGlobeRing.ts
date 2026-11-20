import { RING_TABLE_SIZE, ringTable, type RingSpec } from '../surface/rings'
import { BAYER4 } from './dither'
import { RING_BANDS_PER_RADIUS, RING_RAMP } from './globe'
import { C } from './palette'
import type { SpriteBuffers } from './closeGlobeSprite'
import type { Shading } from './closeGlobeShade'

const RING_UNLIT_FACE = C.mist
export const RING_SHADOW = C.steel

export function ringShadowed(u: number, v: number, depth: number, lx: number, ly: number, lz: number): boolean {
  const dot = u * lx + v * ly + depth * lz
  const pp = u * u + v * v + depth * depth
  return dot < 0 && pp - dot * dot < 1
}

export function ringOuterE(ring: RingSpec, R: number): number {
  const span = ring.outer - ring.inner
  const extra = Math.max(0, (2 / R - span) / 2)
  return ring.outer + extra
}

export function ringPass(ring: RingSpec, R: number, half: number, s: Shading, buf: SpriteBuffers): void {
  const span = ring.outer - ring.inner
  const extra = Math.max(0, (2 / R - span) / 2)
  const innerE = ring.inner - extra
  const outerE = ring.outer + extra
  const innerE2 = innerE * innerE
  const outerE2 = outerE * outerE
  const cosT = Math.cos(ring.tilt)
  const sinT = Math.sin(ring.tilt)
  const faceLit = -s.ly * sinT + s.lz * cosT > 0
  const table = ringTable(ring)
  const tableScale = (RING_TABLE_SIZE - 1) / span
  const size = 2 * half
  const reach = outerE * R
  const yLo = Math.max(0, Math.floor(half - reach * cosT) - 1)
  const yHi = Math.min(size - 1, Math.ceil(half + reach * cosT) + 1)
  const lx = s.lx
  const ly = s.ly
  const lz = s.lz
  const phX = s.phX
  const phY = s.phY
  const index = buf.index
  const cover = buf.cover
  const emissive = buf.emissive
  const spanLo = buf.spanLo
  const spanHi = buf.spanHi
  const stride = buf.stride
  for (let py = yLo; py <= yHi; py++) {
    const v = -(py + 0.5 - half) / R
    const b = v / cosT
    const b2 = b * b
    if (b2 > outerE2) {
      continue
    }
    const uOut = Math.sqrt(outerE2 - b2)
    const uInSq = innerE2 - b2
    const uIn = uInSq > 0 ? Math.sqrt(uInSq) : 0
    const depth = b * sinT
    const screenBase = v * v
    const bayerRow = ((py + phY) & 3) << 2
    const discU = b < 0 && 1 - screenBase > 0 ? Math.sqrt(1 - screenBase) : 0
    let rowLo = spanLo[py]
    let rowHi = spanHi[py]
    for (let seg = 0; seg < 2; seg++) {
      let lo: number
      let hi: number
      if (uIn > 0) {
        lo = seg === 0 ? -uOut : uIn
        hi = seg === 0 ? -uIn : uOut
      } else {
        if (seg === 1) {
          break
        }
        lo = -uOut
        hi = uOut
      }
      for (let part = 0; part < 2; part++) {
        let pLo = lo
        let pHi = hi
        if (discU > 0) {
          if (part === 0) {
            pHi = Math.min(hi, -discU)
          } else {
            pLo = Math.max(lo, discU)
          }
        } else if (part === 1) {
          break
        }
        if (pHi < pLo) {
          continue
        }
        const x0 = Math.max(0, Math.floor(half + pLo * R - 0.5) - 1)
        const x1 = Math.min(size - 1, Math.ceil(half + pHi * R - 0.5) + 1)
        for (let px = x0; px <= x1; px++) {
          const u = (px + 0.5 - half) / R
          const rho2 = u * u + b2
          if (rho2 < innerE2 || rho2 > outerE2) {
            continue
          }
          const screen2 = u * u + screenBase
          if (depth >= 0) {
            if (screen2 < 1 && depth <= Math.sqrt(1 - screen2)) {
              continue
            }
          } else if (screen2 < 1) {
            continue
          }
          const rho = Math.sqrt(rho2)
          let ti = ((rho - ring.inner) * tableScale + 0.5) | 0
          ti = ti < 0 ? 0 : ti >= RING_TABLE_SIZE ? RING_TABLE_SIZE - 1 : ti
          if (table[ti] <= BAYER4[bayerRow | ((px + phX) & 3)]) {
            continue
          }
          let colour: number = RING_UNLIT_FACE
          if (faceLit) {
            const dot = u * lx + v * ly + depth * lz
            const pp = u * u + screenBase + depth * depth
            const shadowed = dot < 0 && pp - dot * dot < 1
            colour = shadowed ? RING_SHADOW : RING_RAMP[((rho * RING_BANDS_PER_RADIUS) | 0) & 3]
          }
          const k = py * stride + px
          index[k] = colour
          cover[k] = 1
          const o = k * 3
          emissive[o] = 0
          emissive[o + 1] = 0
          emissive[o + 2] = 0
          if (px < rowLo) {
            rowLo = px
          }
          if (px > rowHi) {
            rowHi = px
          }
        }
      }
    }
    spanLo[py] = rowLo
    spanHi[py] = rowHi
  }
}
