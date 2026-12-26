import type { RGB } from '../../../../base/math'

/* How it stands at the middle of the upper edge, in cells: the years, the ages under them, and the pace. */
export const PANEL = {
  top: 11, years: { scale: 2, digit: 2, gap: 8, blank: 8, wide: 6 }, ages: { y: 54, scale: 2, apart: 56, dots: 4, flag: 16, key: 20 }, pace: { y: 104, wide: 9, gap: 3, key: 8 },
  dial: { rx: 30, ry: 7, up: 9, moon: 2 }, back: { y: 56, x: 40, high: 58, a: 0.85 },
} as const

export const TINT = { figure: [255, 236, 196], word: [226, 222, 238], quiet: [120, 124, 156], lit: [255, 214, 110], none: [64, 62, 84], mark: [255, 232, 170] } as const satisfies Record<string, RGB>

/* How strongly an age that is over, the present one, the next one and one after it stand there. */
export const SEEN = { over: 0.45, now: 1, next: 0.62, later: 0.3 } as const

/* How often the moon goes over the dial in a second, at each pace, and how much faster the days about him pass where they pass one by one. */
export const MOON = [0.1, 0.2, 0.42, 0.75, 1.2] as const
export const HASTE = [0.6, 1, 1.6, 1.6, 1.6] as const

/* The ring about her while he lies down, as far out as the one that fills when she leaves. */
export const LIES = { out: 6, thick: 2, ink: [255, 232, 170], dim: 0.4, lit: 1 } as const

/* What woke him: over her, so far up, with its room, how large it is drawn, and how large another world is drawn; seconds it takes to come. */
export const SIGN = { up: 92, from: 48, rim: 11, scale: 2, globe: 17, gap: 12, comes: 0.35, under: 48 } as const

/* Seconds a key stays down in the picture. */
export const TAP_S = 0.16

/* The word beside the key that sets the mark, and how far from it. */
export const WORD = { until: 'until', gap: 4 } as const
