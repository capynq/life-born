/* When the pointer leads. It has to go more than `off` cells from where it last lay; after `rest` seconds without a move it lies where it is, so a table that shakes never adds up to that. Still for `lasts` seconds, with nothing aimed by it, his own look leads again; the cross goes out over `fades`. */
export const POINTING = { off: 4, rest: 0.5, lasts: 5, fades: 0.6 } as const

/* How the tools take what the pointer lies near, in cells: as far as `catch` from it a thing is still meant, one that drifts away is helped from as far as `lost`; and the one that is ringed stays so until another is nearer by a share of `stays`. A wall in the way counts as no farther than `wall` of the catch. The glass only reads, so it takes what lies within `reads` and is silent about the rest. */
export const NEARBY = { catch: 26, lost: 64, stays: 0.8, wall: 0.9, reads: 15 } as const

/* The mark at the end of the reach for a pointer that lies on something beyond it: a bar so long to each side, bent and so strong; dots that lead to it from `from` cells off, one every `step`; and how dim the cross is then. */
export const OUTREACH = { half: 5, bow: 1.6, a: 0.85, from: 16, step: 6, dots: 0.7, cross: 0.38 } as const
