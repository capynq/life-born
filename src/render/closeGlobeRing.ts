import type { RingSpec } from '../surface/rings'
import { BAYER4 } from './dither'
import { ringLookOf } from './ringLook'
import { FAR_FACE_DENSITY, LIT_SHARE, LIT_TOWARD, RING_SHADOW, RING_STEPS, RING_UNLIT, SHADOW_SOFT, UNLIT_SHARE } from './ring.constants'
import type { SpriteBuffers } from './closeGlobeSprite'
import type { Shading } from './closeGlobeShade'

/* How deep in the planet's shadow a ring point is: over 0 inside it, 1 on its axis, 0 or less outside it or on the sunward side. */
export function ringShade(u: number, v: number, depth: number, lx: number, ly: number, lz: number): number {
  const dot = u * lx + v * ly + depth * lz
  return dot < 0 ? 1 - (u * u + v * v + depth * depth - dot * dot) : 0
}

export function ringOuterE(ring: RingSpec, R: number): number {
  const span = ring.outer - ring.inner
  const extra = Math.max(0, (2 / R - span) / 2)
  return ring.outer + extra
}

/* What the shading of the globe under a ring reads of it. */
export function ringInto(s: Shading, ring: RingSpec | null): void {
  s.ringOn = ring !== null
  if (ring !== null) {
    s.ringTable = ringLookOf(ring).density
    s.ringInner = ring.inner
    s.ringOuter = ring.outer
    s.ringScale = (RING_STEPS - 1) / (ring.outer - ring.inner)
    s.ringNy = -Math.sin(ring.tilt)
    s.ringNz = Math.cos(ring.tilt)
  }
}

/* A world's ring on its sprite (LB-134), `half` and `halfY` where the centre sits: the far half beside the globe, the near half over it, each plate in its own inks, brighter toward the star, and the planet's shadow across it with a soft edge. */
export function ringPass(ring: RingSpec, R: number, half: number, s: Shading, buf: SpriteBuffers, halfY = half): void {
  const span = ring.outer - ring.inner
  const extra = Math.max(0, (2 / R - span) / 2)
  const innerE = ring.inner - extra
  const outerE = ring.outer + extra
  const innerE2 = innerE * innerE
  const outerE2 = outerE * outerE
  const cosT = Math.cos(ring.tilt)
  const sinT = Math.sin(ring.tilt)
  const faceLit = -s.ly * sinT + s.lz * cosT > 0
  const { density, ink, dark } = ringLookOf(ring)
  const thin = faceLit ? 1 : FAR_FACE_DENSITY
  const tableScale = (RING_STEPS - 1) / span
  const wide = Math.ceil(2 * half)
  const tall = Math.ceil(2 * halfY)
  const reach = outerE * R
  const yLo = Math.max(0, Math.floor(halfY - reach * cosT) - 1)
  const yHi = Math.min(tall - 1, Math.ceil(halfY + reach * cosT) + 1)
  const { lx, ly, lz, phX, phY } = s
  const { index, cover, emissive, spanLo, spanHi, stride } = buf
  for (let py = yLo; py <= yHi; py++) {
    const v = -(py + 0.5 - halfY) / R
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
        const x1 = Math.min(wide - 1, Math.ceil(half + pHi * R - 0.5) + 1)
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
          ti = ti < 0 ? 0 : ti >= RING_STEPS ? RING_STEPS - 1 : ti
          const bayer = BAYER4[bayerRow | ((px + phX) & 3)]
          if (density[ti] * thin <= bayer) {
            continue
          }
          const toward = u * lx + v * ly + depth * lz
          let colour = faceLit && bayer * 0.6 + 0.2 < LIT_SHARE + (LIT_TOWARD * toward) / rho ? ink[ti] : dark[ti]
          if (s.ambient > 0) {
            colour = bayer < UNLIT_SHARE ? RING_UNLIT : RING_SHADOW
          } else if (ringShade(u, v, depth, lx, ly, lz) > bayer * SHADOW_SOFT) {
            colour = RING_SHADOW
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
