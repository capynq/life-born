import type { RGB } from '../../../base/math'

/* Water clouds from the lit side to the shaded one, and the haze of a world without water in shares of its dust. */
export const CLOUD: readonly RGB[] = [[250, 246, 238], [222, 226, 236], [186, 198, 220]]
export const HAZE = [1.16, 0.98, 0.78] as const

/* When she is in the cloud, 0 to 1 of the way down: it closes, it opens. */
export const VEIL = { from: 0.1, close: 0.38, open: 0.58, to: 0.86, gone: 0.9, hole: 0.46, clear: 0.84 } as const

/* How much larger the cloud is seen as she nears it, and the clear round about her. */
export const GROW = 4.6
export const ABOUT = 70

/* The cloud is read at every so many cells each way, and lies smooth between them: at fewer while it is seen large. */
export const BLOCK = { fine: 4, wide: 8, small: 1.1 } as const
