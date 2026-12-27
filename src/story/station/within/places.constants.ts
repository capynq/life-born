/* What stands in the rooms and where. */
export const PLACES = {
  bunk: { x0: 62, x1: 89, y: 33 },
  stove: { x: 102 },
  table: { x0: 119, x1: 139, y: 31 },
  seats: [{ x: 114, left: false }, { x: 144, left: true }],
  bed: { x0: 152, x1: 176, y: 34 },
  pipe: { x: 270 },
  bench: { x0: 312, x1: 342, y: 36 },
  wheel: { x: 296, y: 26 },
  chair: { x: 378 },
} as const
