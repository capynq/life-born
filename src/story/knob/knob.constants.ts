import type { RGB } from '../base/math'

export const KNOB = { top: [255, 248, 214], side: [255, 208, 112], foot: [24, 20, 34] } as const satisfies Record<string, RGB>

/* On the old ship: where from her middle, and how much of its gold the years have left. */
export const OLD_KNOB = { x: -14, y: -13, worn: 0.8 } as const
