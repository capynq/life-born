import { clamp, mix, packed, type RGB } from '../../base/math'
import { COLD_EDGE, DEEP, EMBERS_AT, LAMP_FROM, MATERIALS, PANEL_AT, RIMS, TONES } from './near.constants'
import type { Lit } from './raster'
import type { Mesh } from './mesh'
import type { Turn } from './turn'

/* A small light by her: where, in her own measure, and how strong. */
export interface Lamp {
  at: [number, number, number]
  much: number
}

/* What lights her: the great light's way and the eye's as she has them, and the small lamps. */
export interface Lights {
  way: readonly [number, number, number]
  eye: readonly [number, number, number]
  much: number
  lamps: readonly Lamp[]
}

/* Where a piece of her is on the picture, how it is turned, and half her length in cells. */
export interface Placed {
  turn: Turn
  x: number
  y: number
  size: number
}

/* How strongly and how sharply a skin throws the light back. */
export interface Gloss {
  much: number
  sharp: number
}

const NEAR = 0.02

/* Puts the points of a mesh on the picture and lights them. */
export function lightMesh(out: Lit, m: Mesh, { turn: t, x, y, size }: Placed, { way, eye, much, lamps }: Lights, gloss: Gloss): void {
  const { at, out: n, along, about, count } = m
  const [lu, lv, lz] = way
  const [eu, ev, ez] = eye
  const l = Math.hypot(lu + eu, lv + ev, lz + ez) || 1
  const [hu, hv, hz] = [(lu + eu) / l, (lv + ev) / l, (lz + ez) / l]
  const turnedIn = m.hollow ? -1 : 1
  for (let i = 0, k = 0; i < count; i++, k += 3) {
    const u = at[k]
    const v = at[k + 1]
    const z = at[k + 2]
    const a = n[k] * turnedIn
    const b = n[k + 1] * turnedIn
    const c = n[k + 2] * turnedIn
    const far = u * t[2] + v * t[5] + z * t[8]
    const s = size / (1 - far * DEEP)
    out.x[i] = x + (u * t[0] + v * t[3] + z * t[6]) * s
    out.y[i] = y + (u * t[1] + v * t[4] + z * t[7]) * s
    out.z[i] = far
    const face = a * eu + b * ev + c * ez
    out.face[i] = face * turnedIn
    const sun = a * lu + b * lv + c * lz
    const shine = Math.max(0, a * hu + b * hv + c * hz) ** gloss.sharp
    let tone = LAMP_FROM.ambient + (Math.max(0, sun) * LAMP_FROM.much + shine * gloss.much) * much
    for (const lamp of lamps) {
      if (lamp.much > NEAR) {
        const du = lamp.at[0] - u
        const dv = lamp.at[1] - v
        const dz = lamp.at[2] - z
        const d = du * du + dv * dv + dz * dz + 0.012
        const g = a * du + b * dv + c * dz
        tone += g > 0 ? (lamp.much * g) / (d * Math.sqrt(d) * 40) : 0
      }
    }
    out.tone[i] = tone
    const e = 1 - Math.max(0, face)
    out.rim[i] = e * e * e * LAMP_FROM.edge * clamp(0.5 - sun)
    const k1 = 0.9 * much
    out.along[i] = (along[k] * lu + along[k + 1] * lv + along[k + 2] * lz) * k1
    out.about[i] = (about[k] * lu + about[k + 1] * lv + about[k + 2] * lz) * k1
  }
}

const table = new Uint32Array(MATERIALS.length * RIMS * TONES)

const pick = (inks: readonly RGB[], f: number, q: number): number => {
  const at = f * (inks.length - 1)
  const k = Math.min(inks.length - 2, Math.floor(at))
  return mix(inks[k][q], inks[k + 1][q], at - k)
}

/* Every ink she can have in this light: `tint` colours what is lit, `embers` and `panel` say how bright those shine. */
export function inksIn(tint: RGB, embers: number, panel: number): Uint32Array {
  let o = 0
  for (let m = 0; m < MATERIALS.length; m++) {
    const own = m === EMBERS_AT ? embers : m === PANEL_AT ? panel : -1
    for (let r = 0; r < RIMS; r++) {
      const cold = own < 0 ? (r / (RIMS - 1)) * 0.62 : 0
      for (let t = 0; t < TONES; t++) {
        const f = t / (TONES - 1)
        const warm = own < 0 ? f : 0
        const c = [0, 1, 2].map((q) => mix(pick(MATERIALS[m], own < 0 ? f : clamp(f * 1.2) * own, q) * mix(1, tint[q] / 255, warm), COLD_EDGE[q], cold))
        table[o++] = packed(Math.round(c[0]), Math.round(c[1]), Math.round(c[2]))
      }
    }
  }
  return table
}
