import type { Box, Spot } from '../plans/plan'

export const wide = ({ x0, y0, x1, y1 }: Box, x: number, y = x): Box => ({ x0: x0 - x, y0: y0 - y, x1: x1 + x, y1: y1 + y })
export const about = ({ x, y }: Spot, r: number): Box => ({ x0: x - r, y0: y - r, x1: x + r, y1: y + r })
export const meets = (a: Box, b: Box): boolean => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1
