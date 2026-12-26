import { packed, type RGB } from '../../../base/math'

/* The inks of a stuff from its dark to its light side. */
export type Stuff = Uint32Array

export const stuffOf = (inks: readonly RGB[]): Stuff => Uint32Array.from(inks, (c) => packed(c[0], c[1], c[2]))
