import { hex, type RGB } from '../../base/math'
import type { Facing } from './pilot.constants'

/* Out of breath, his hands on his knees; the letters are the inks of the pilot. */
export const SPENT: Record<Facing, readonly string[]> = {
  front: ['...wwwww...', '..wwwwwww..', '.wwwwwwwww.', '.wwgggggww.', '.wglggggGw.', '.wggggGGGs.', '.swgGGGgss.', '..sssssss..', '.wwrrrrrss.', '.ww.wwss.s.', 'ww.wwwss.ss', 'bbbwww.sbbb', '..www.sss..', '..bbb.bbb..'],
  side: ['.....wwwww.', '.pp.wwwwwww', 'pppwwwwgggg', 'pPpwwwggglg', 'ppPwwwggggg', '.pppswwwGGg', '.wwwrrssss.', '..wwwrrww..', '..wwss.ww..', '...www.sb..', '...wwwssb..', '....wwss...', '...wwss....', '...bbbb....'],
  back: ['...ppppp...', '..pppppppw.', '.wpPPPPPpw.', '.wpPyyyPpw.', '.wpPPPPPps.', '.swpppppss.', '..sssssss..', '.wwwwwwsss.', '.ww.wwss.s.', 'ww.wwwss.ss', 'bbbwww.sbbb', '..www.sss..', '..bbb.bbb..'],
}
/* So many of its rows are head and back: they rise and fall with his breath. */
export const HEAVES = 7

/* From how much want of air on he has to stop now and then, so many seconds of walking apart, and for how long; one who stands bends down after so long. */
export const STOPS = { from: 0.62, first: 4, apart: [11, 17], lasts: 1.9, stands: 1.4 } as const

/* What the want of air takes of his pace. */
export const HEAVY = 0.25

/* A breath is a small cloud: from how much want on it is seen, how high his mouth is, how much of his own way it keeps, and how it goes. */
export const CLOUD = { from: 0.12, z: 13, low: 9, ahead: 5, along: 0.8, v: 9, up: 4, life: 1.15, r: 1.3, grow: 2.4, a: 0.72, bits: 4 } as const
export const CLOUD_INK: RGB = hex('#e8f4fa')

/* What his helmet's glass turns to, and how much of it is left at the worst. */
export const FOG: RGB = hex('#c4d2da')
export const FOGGED = 0.9
