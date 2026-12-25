import type { Point } from './skin'

/* A way she is turned: where her nose, her right side and her deck look on the picture: x right, y down, z at the viewer. */
export type Turn = Float32Array

/* Her nose at `heading` on the picture, then leant by `lean` about a line in it that lies at `about`. */
export function turnInto(out: Turn, heading: number, about: number, lean: number): void {
  const ch = Math.cos(heading)
  const sh = Math.sin(heading)
  const x = Math.cos(about)
  const y = Math.sin(about)
  const c = Math.cos(lean)
  const s = Math.sin(lean)
  const put = (at: number, u: number, v: number, w: number): void => {
    const d = (u * x + v * y) * (1 - c)
    out[at] = u * c + y * w * s + x * d
    out[at + 1] = v * c - x * w * s + y * d
    out[at + 2] = w * c + (x * v - y * u) * s
  }
  put(0, ch, sh, 0)
  put(3, -sh, ch, 0)
  put(6, 0, 0, 1)
}

export const across = (t: Turn, [u, v, z]: Point): number => u * t[0] + v * t[3] + z * t[6]
export const down = (t: Turn, [u, v, z]: Point): number => u * t[1] + v * t[4] + z * t[7]
export const near = (t: Turn, [u, v, z]: Point): number => u * t[2] + v * t[5] + z * t[8]

/* A way on the picture as she has it: along her nose, her right and her deck. */
export const inHer = (t: Turn, x: number, y: number, z: number): [number, number, number] => [x * t[0] + y * t[1] + z * t[2], x * t[3] + y * t[4] + z * t[5], x * t[6] + y * t[7] + z * t[8]]
