import { RIMS } from '../belt.constants'

export type Form = 0 | 1 | 2 | 3

/* How far a lump of ore goes at a bearing, in cells: four forms, each with its own corners. */
export function rimAt(form: Form, way: number): number {
  const { r, by, turn } = RIMS[form]
  return r * (1 + by[0] * Math.sin(way * 2 + turn[0]) + by[1] * Math.sin(way * 3 + turn[1]) + by[2] * Math.sin(way * 5 + turn[2]))
}

/* The largest it goes anywhere. */
export const widest = (form: Form): number => RIMS[form].r * (1 + RIMS[form].by[0] + RIMS[form].by[1] + RIMS[form].by[2])
