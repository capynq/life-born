import { TAU } from '../../base/math'

/* A drawing of light: lines in space. `x` right, `y` up, `z` toward the eye, about 1 from the middle to the edge. */
export type P = readonly [number, number, number]

/* `c` 0 its own colour, 1 pale, 2 what is broken or patched. */
export interface Line {
  p: readonly P[]
  c: 0 | 1 | 2
}

const around = (a: number, r: number, y: number): P => [Math.cos(a) * r, y, Math.sin(a) * r]

export const arc = (n: number, f: (t: number) => P): P[] => Array.from({ length: n + 1 }, (_, k) => f(k / n))

export const ring = (r: number, y: number, n = 18): P[] => arc(n, (t) => around(t * TAU, r, y))

export const line = (c: Line['c'], ...p: P[]): Line => ({ p, c })

/* A thing turned on a wheel, from its outline of radius and height; rings at some of its corners. */
export const wheel = (o: readonly (readonly [number, number])[], n: number, at: readonly number[]): Line[] => [
  ...Array.from({ length: n }, (_, k) => line(0, ...o.map(([r, y]) => around((k / n) * TAU, r, y)))),
  ...at.map((k) => line(1, ...ring(o[k][0], o[k][1]))),
]

export const ball = (r: number, lon: number, lat: number): Line[] => [
  ...Array.from({ length: lon }, (_, k) => line(0, ...arc(14, (t) => around((k / lon) * TAU, Math.cos((t - 0.5) * Math.PI) * r, Math.sin((t - 0.5) * Math.PI) * r)))),
  ...Array.from({ length: lat }, (_, k) => {
    const b = ((k + 1) / (lat + 1) - 0.5) * Math.PI
    return line(0, ...ring(Math.cos(b) * r, Math.sin(b) * r, 24))
  }),
]

/* Every point of a drawing taken elsewhere. */
export const moved = (all: readonly Line[], f: (p: P) => P): Line[] => all.map((k) => ({ ...k, p: k.p.map(f) }))
