/* The coarse grid's step in art pixels, the same as the soft cloud's cell. */
export const NODE_PX = 4

/* Where the event stands on the screen, in art pixels: its origin and how long a side of the box is. */
export interface BangView {
  w: number
  h: number
  ox: number
  oy: number
  box: number
}
