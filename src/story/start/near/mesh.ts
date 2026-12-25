import { clamp, TAU } from '../../base/math'
import { FLAT } from './near.constants'
import type { Point, Skin, Surface } from './skin'

/* A piece of her body: points with the way each looks, the two ways along its skin, and its triangles. `u` to the nose, `v` to her right, `z` up out of her deck. */
export interface Mesh {
  count: number
  at: Float32Array
  out: Float32Array
  along: Float32Array
  about: Float32Array
  uv: Float32Array
  tris: Uint16Array
  /* One looks into it: only its far wall is seen. */
  hollow: boolean
  skin: Skin
}

const STEP = 0.002

function cross(a: Point, b: Point): [number, number, number] {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}

function unit([x, y, z]: Point): [number, number, number] {
  const l = Math.hypot(x, y, z) || 1
  return [x / l, y / l, z / l]
}

/* The way a surface goes at a place, by a small step to both sides. */
function slope(f: Surface, s: number, t: number, ds: number, dt: number): [number, number, number] {
  const a = f(clamp(s - ds), t - dt)
  const b = f(clamp(s + ds), t + dt)
  return [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
}

/* A sheet of `n` by `m` fields over a surface; `from` is a place inside, which its skin looks away from. */
export function sheet(f: Surface, n: number, m: number, from: (s: number, t: number) => Point, skin: Skin, hollow = false): Mesh {
  const count = (n + 1) * (m + 1)
  const mesh: Mesh = { count, at: new Float32Array(count * 3), out: new Float32Array(count * 3), along: new Float32Array(count * 3), about: new Float32Array(count * 3), uv: new Float32Array(count * 2), tris: new Uint16Array(n * m * 6), hollow, skin }
  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= m; j++) {
      const o = i * (m + 1) + j
      const s = i / n
      const t = j / m
      const p = f(s, t)
      const along = unit(slope(f, s, t, STEP, 0))
      const about = unit(slope(f, clamp(s, 0.01, 0.99), t, 0, STEP))
      const c = from(s, t)
      const away: Point = [p[0] - c[0], p[1] - c[1], p[2] - c[2]]
      let out = cross(along, about)
      if (Math.hypot(...out) < 0.05) {
        out = [...away]
      }
      const side = out[0] * away[0] + out[1] * away[1] + out[2] * away[2] < 0 ? -1 : 1
      mesh.at.set(p, o * 3)
      mesh.out.set(unit([out[0] * side, out[1] * side, out[2] * side]), o * 3)
      mesh.along.set(along, o * 3)
      mesh.about.set(about, o * 3)
      mesh.uv[o * 2] = s * (skin.w - 0.01)
      mesh.uv[o * 2 + 1] = t * (skin.h - 0.01)
    }
  }
  let k = 0
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < m; j++) {
      const o = i * (m + 1) + j
      mesh.tris.set([o, o + 1, o + m + 1, o + 1, o + m + 2, o + m + 1], k)
      k += 6
    }
  }
  return mesh
}

/* Closer together at both ends, where a round body bends most. */
export const eased = (s: number): number => 0.5 - 0.5 * Math.cos(s * Math.PI)

/* A body turned about a line along her: `wide` gives its half-width at a place `s` of its length. */
export const turned = (at: Point, from: number, to: number, wide: (s: number) => number, flat = 1): Surface => (s, t) => {
  const r = wide(s)
  const a = t * TAU
  return [at[0] + from + (to - from) * s, at[1] + Math.cos(a) * r, at[2] + Math.sin(a) * r * flat]
}

/* A part of a round egg from its top, `down` of the half circle; its measure in three directions. */
export const egg = (at: Point, [a, b, c]: Point, from: number, to: number): Surface => (s, t) => {
  const e = (from + (to - from) * s) * Math.PI
  const w = Math.sin(e)
  return [at[0] + Math.cos(t * TAU) * w * a, at[1] + Math.sin(t * TAU) * w * b, at[2] + Math.cos(e) * c]
}

/* Half the hull's width at `u`, as the small picture of her has it. */
export function hullWide(u: number): number {
  return u >= 0.98 || u <= -0.88 ? 0.002 : 0.4 * Math.pow(Math.max(0.00001, 1 - Math.pow(Math.abs((u - 0.02) / (u > 0.02 ? 0.97 : 0.92)), 2.3)), 0.62)
}

export const hullTop = (u: number): number => hullWide(u) * FLAT
