/* Where one looks at the universe from: a place in the box, 0 to 1 a side, and how many cells a side of the box is long. */
export interface SkyView {
  u: number
  v: number
  box: number
}

const half = (d: number): number => d - Math.round(d)

/* From the middle of the picture, in cells; the nearest of the box's images. */
export const acrossOf = (view: SkyView, u: number): number => half(u - view.u) * view.box
export const downOf = (view: SkyView, v: number): number => half(v - view.v) * view.box
