import type { V3 } from './solids'
import type { GAZES } from './traits.constants'

type Muzzle = readonly (readonly [number, number, number, number, number, number])[]

interface FurredLook {
  /* An ear on the right: its radii, its place and how far it leans out. */
  ear: { rx: number; ry: number; x: number; y: number; roll: number }
  wide: number
  /* The muzzle's balls, as centre and radii. */
  muzzle: Muzzle
  nose: V3
  noseRows: string
  /* From the nose down to the mouth. */
  lip: number
  eyes: number
  gaze: keyof typeof GAZES
  /* The row the head's middle stands on. */
  stand: number
}

const SHORT: Muzzle = [[0, 7, 9, 6, 4.6, 5.5]]
const plain = { wide: 12, muzzle: SHORT, nose: [0, 4.4, 14.6], noseRows: 'hnnn nnnn .nn.', lip: 3.4, eyes: 5.9, gaze: 'fur', stand: 28 } as const
const ear = (rx: number, ry: number, x: number, y: number, roll: number): FurredLook['ear'] => ({ rx, ry, x, y, roll })

export const FURRED = {
  stag: { ...plain, ear: ear(3, 6.8, 13.8, -5.5, 1.2), muzzle: [[0, 7, 8, 5.4, 6, 7], [0, 9, 12.5, 4.6, 3.8, 4]], nose: [0, 7, 16.4], gaze: 'stag', stand: 32 },
  paw: { ...plain, ear: ear(4.6, 4.4, 9.5, -9.5, 0.4) },
  rabbit: { ...plain, ear: ear(3.4, 11, 5.5, -17, 0.14), noseRows: 'nn nn', lip: 2.6, gaze: 'rabbit', stand: 32 },
  acorn: { ...plain, ear: ear(2.6, 4.8, 10, -11, 0.6), wide: 10, muzzle: [[0, 6.4, 9, 4.4, 3.6, 5]], nose: [0, 4, 13.8], noseRows: 'nn nn', lip: 2, eyes: 5.4, gaze: 'acorn', stand: 31 },
  ram: { ...plain, ear: ear(3, 6, 14, 0.5, 2) },
  fox: { ...plain, ear: ear(5.2, 8.5, 9.5, -12, 0.42) },
  bear: { ...plain, ear: ear(4, 3.8, 13, -10, 0.6) },
  mammoth: { ...plain, ear: ear(6.5, 9, 14.5, 0, -0.25) },
  camel: { ...plain, ear: ear(2.4, 4, 9, -7.6, 1) },
} as const satisfies Record<string, FurredLook>

export type FurredCharge = keyof typeof FURRED
