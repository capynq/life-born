import { hex, type RGB } from '../base/math'

/* He wears one piece of each kind. The back and the boots have none of these yet. */
export type Kind = 'glass' | 'cloth' | 'back' | 'boots'
export type Garb = 'mask' | 'cloak'

/* `id`: its number on whatever ground it lies on. */
export const GARBS: Readonly<Record<Garb, { kind: Kind; id: number }>> = { mask: { kind: 'glass', id: 910 }, cloak: { kind: 'cloth', id: 911 } }
export const ALL = Object.keys(GARBS) as Garb[]

export const isGarb = (kind: string): kind is Garb => kind in GARBS

/* He puts a piece on with one hand: so long, and so soon it is up; taking one off it is up at that share of the hold. */
export const DONS = { s: 1.25, eases: 0.22, lifts: 0.35 } as const

/* E held for so many seconds takes the mask off his face, so far before him, half as wide as it lies, on ground no more uneven than that; the drawn key comes `from` so many seconds of it on. */
export const DOFFS = { by: 7, half: 6, even: 2, z: 9, out: 16, up: 18, holds: 0.6, from: 0.08 } as const

/* `&suit` puts both this far from where he comes down. */
export const BESIDE = { by: 54, apart: 26, step: 8, seek: 160 } as const

/* The letters of the mask on the small drawing of him: hide, its shade, its eyes, the snout, the strap. */
export const HIDE: Readonly<Record<string, RGB>> = { h: hex('#6b4a34'), H: hex('#3f2a24'), e: hex('#ffd23e'), n: hex('#1c1218'), k: hex('#8a6242') }
export const EYE_LIGHT: RGB = [255, 206, 70]

/* The colours a village sews with, one a village; the first is the cloth the cloak began as. */
export const CLOTHS: readonly RGB[] = [hex('#c8553d'), hex('#3f8f8a'), hex('#d9a441'), hex('#7a5ea8'), hex('#5d8f4a'), hex('#c97b9a'), hex('#4a72b0'), hex('#b98a62')]
export const SEAM: RGB = hex('#f3e3c0')
/* So many patches it has room for. */
export const PATCHES = 6
