import { hex, type RGB } from '../../base/math'
import { HOOP } from '../../leap/leap.constants'
import { HIDE } from '../../suit/suit.constants'

export type Facing = 'front' | 'side' | 'back'

/* The pilot on foot, a letter an ink; `side` looks to the right. */
export const BODY: Record<Facing, readonly string[]> = {
  front: ['...wwwww...', '..wwwwwww..', '.wwgggggww.', '.wglggggGw.', '.wggggGGGs.', '.swgGGGgss.', '..sssssss..', '..rrrrrrr..', '.wwwwwwwws.', 'wwswwwwwsss', 'wwswrywwsss', 'wwswwwwwsss', 'bb.wwwws.bb', '...wwsss...'],
  side: ['...wwwww...', '..wwwwwww..', '..wwwwgggg.', '..wwwggglg.', '..wwwggggg.', '..swwwGGg..', '...ssssss..', '.prrrrrr...', 'ppPwwwww...', 'pppwwwws...', 'pPpwwsws...', 'pppwwsws...', '.ppwwbbs...', '...wwss....'],
  back: ['...wwwww...', '..wwwwwww..', '.wwwwwwwww.', '.wwwwwwwss.', '.wwwwwwsss.', '.swwwwssss.', '..sssssss..', '..rpppppr..', '.wpppppPps.', 'wwpPPPppPss', 'wwppyyppPss', 'wwpPPPppPss', 'bb.ppppP.bb', '...wwsss...'],
}

/* His head turned to the right: so many rows, laid over his breast; to the left it is the same the other way round. */
export const TURNED: readonly string[] = ['...wwwww...', '..wwwwwww..', '.wwwwgggg..', '.wwwggglgg.', '.wwwggggGg.', '.swwwGGGg..', '..sssssss..']
/* He shakes his head, so long and with so many turns: there is no way on. */
export const NAY = { s: 1.1, turns: 5 } as const

const STAND = ['..www.sss..', '..www.sss..', '..www.sss..', '..bbb.bbb..']
const STILL = ['...wwss....', '...wwss....', '...wwss....', '...bbbb....']

/* His legs through one double stride. */
export const LEGS: Record<'front' | 'side', readonly (readonly string[])[]> = {
  front: [STAND, ['..www.sss..', '..www.sss..', '..bbb.sss..', '......bbb..'], STAND, ['..www.sss..', '..www.sss..', '..www.bbb..', '..bbb......']],
  side: [STILL, ['...wwsss...', '..www.sss..', '..ww...ss..', '..bb...bbb.'], STILL, ['...ssww....', '..sss.www..', '..ss...ww..', '..bb...bbb.']],
}

export const INKS: Readonly<Record<string, RGB>> = { w: hex('#fffaf0'), s: hex('#b3b9d2'), g: hex('#3fa8b4'), G: hex('#1f6a7c'), l: hex('#c9fff4'), r: hex('#e8743a'), b: hex('#5b4a58'), p: hex('#8a92b4'), P: hex('#5b6488'), y: hex('#ffd880'), o: HOOP, x: hex('#ffffff'), X: hex('#0a1c28'), t: hex('#1e1022'), T: hex('#e0203c'), ...HIDE }
export const OUTLINE = hex('#0c0d18')
export const LANTERN: RGB = [255, 226, 168]
export const GLASS_LIGHT: RGB = [150, 250, 240]
export const SHADOW: RGB = [26, 20, 36]

/* Cells a second on land, ankle deep and knee deep, and under a load. */
export const PACE = { land: 56, shallow: 38, knee: 26, laden: 0.82, ease: 11, stride: 28, least: 5 } as const

/* How deep his legs are in the water at each depth. */
export const SUNK = [0, 2, 5, 5] as const

/* The highest step he climbs, and how near the edge of the made ground he goes. */
export const STEP_UP = 4
/* So high he climbs and so deep he jumps once he has pushed against it for so many frames. */
export const CLIMB = { up: 10, down: 26, after: 9 } as const
export const EDGE = { x: 6, top: 20, foot: 6 } as const

/* His legs on the back of a beast. */
export const ASTRIDE = {
  front: ['.www...sss.', '.ww.....ss.', '.bb.....bb.'],
  side: ['...wwww....', '.....www...', '.....ww....', '.....bbb...'],
} as const satisfies Readonly<Record<'front' | 'side', readonly string[]>>
