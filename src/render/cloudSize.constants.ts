/* How large a dead star's cloud is in space (LB-138), in world units, by the star's seed alone: about an eighth of a common galaxy's radius (most lie between 64 and 164), so a galaxy in view shows it as a shape of a dozen art pixels or more. It never asks which galaxy the star is in: that is known late, and changes. */
export const SIZE = { from: 10.2, span: 3, large: 1.12 } as const
/* A heavier star throws its shell further: a blast is this much of the size at the lightest and that much at the heaviest. */
export const BLAST = { light: 0.92, heavy: 1.18, fromMass: 10, massSpan: 50 } as const

/* How it gets there, from its star out to its whole size at GROWN_S on the death's own clock: fast, then ever slower, and at rest at the end. */
export const GROWN_S = 7
export const EASE_OUT = 1.8
export const BLAST_POWER = 0.36
export const NEBULA_POWER = 0.7

export const SIZE_SALT = 0x737a
