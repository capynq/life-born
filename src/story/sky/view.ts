/* Where one looks at the universe from: a place in the box, 0 to 1 a side, and how many cells a side of the box is long. */
export interface SkyView {
  u: number
  v: number
  box: number
}

/* The shorter way over the box, whose sides meet: a half of it at most. */
export const half = (d: number): number => d - Math.round(d)

/* From the middle of the picture, in cells; the nearest of the box's images. */
export const acrossOf = (view: SkyView, u: number): number => half(u - view.u) * view.box
export const downOf = (view: SkyView, v: number): number => half(v - view.v) * view.box

/* Below so many cells, or so small a share of its size, a view has not moved. */
const STILL = { cells: 0.02, grows: 1e-4 } as const

export const stands = (view: SkyView, was: SkyView): boolean =>
  Math.abs(view.u - was.u) * view.box <= STILL.cells && Math.abs(view.v - was.v) * view.box <= STILL.cells && Math.abs(view.box / was.box - 1) <= STILL.grows
