import type { RGB } from '../../../base/math'

/* Water clouds from the lit side to the shaded one, and the haze of a world without water in shares of its dust. */
export const CLOUD: readonly RGB[] = [[250, 246, 238], [222, 226, 236], [186, 198, 220]]
export const HAZE = [1.16, 0.98, 0.78] as const

/* When she is in the cloud, 0 to 1 of the way down: it closes, it opens. */
export const VEIL = { from: 0.1, close: 0.38, open: 0.58, to: 0.86, gone: 0.9, hole: 0.46, clear: 0.84 } as const

/* While she goes from place to place of one world the cloud has no gaps: so much thicker, until the ground shows again. */
export const SHUT = { more: 0.36, from: 0.5, to: 0.62 } as const

/* Over the edge of the made ground the cloud lies so far in, torn by so much but never less than `least`, and is `thick` so far on; where it lies in the least it goes in waves, `finer` than its tongues, so that no line of it is straight; in cells of the screen. It draws back `from` there `to` there of the way down. */
export const RIM = { in: 84, torn: 330, least: 44, waves: 120, fine: 0.16, finer: 3.1, soft: 50, thick: 0.35, from: 0.62, to: 0.9 } as const

/* How much larger the cloud is seen as she nears it, and the clear round about her. */
export const GROW = 4.6
export const ABOUT = 70

/* The cloud is read at every so many cells each way, and lies smooth between them: at fewer while it is seen large. */
export const BLOCK = { fine: 4, wide: 8, small: 1.1 } as const
