import { hex, ramp, type RGB } from '../../base/math'

export const WATERY: readonly RGB[] = [[214, 238, 246], [120, 196, 224]]
export const LIVELY: readonly RGB[] = [[190, 236, 150], [96, 176, 110]]
export const SPARKS: readonly RGB[] = [[255, 250, 226], [255, 186, 92]]
export const GLAD: RGB = [255, 214, 130]
export const WARM: RGB = [255, 200, 110]
export const FLAME: RGB = [255, 214, 150]
export const PULL: RGB = [150, 230, 240]
export const GAP: RGB = [22, 10, 16]
export const COLD_BEAD: RGB = [206, 214, 230]
export const LINE = hex('#160c14')
export const SHADE: RGB = [26, 14, 26]

const RUST = ramp('#2a1a22', '#5a3230', '#9a5a40', '#d08e5c', '#ffd9a0')
const STEEL = ramp('#1e2234', '#454d68', '#7d88a6', '#b9c3d6', '#f4f6fa')

/* Torn plates of an old hull, each with a bent edge, a rib and rivets; after them lumps of iron as they fall from the sky, rust with a bright break; last what is left of a probe that came down: its dish on a bent arm, and a wing of blue cells. */
export const PLATES = 3
export const LUMPS = 3
export const SHAPES: readonly (readonly string[])[] = [
  ['....sssssss....', '..sSSSSSSSSss..', '.sSoSSSSSSoSSd.', 'sSSSSrrSSSSSSdd', 'dSoSSrrrSSoSddd', '.ddddddddddddd.', '..eeeeeeeeeee..'],
  ['..iiiiii.......', '.iIIIIIIiii....', 'iIoIIIIIIIIiii.', 'iIIIrrIIIIoIIid', '.dIIIrrIIIIIddd', '..ddddIIoIddd..', '.....dddddee...'],
  ['.......ssssss..', '....sssSSSSSSs.', '..sSSSSSoSSSSSd', 'sSSoSrrSSSSoSdd', 'dSSSSSrrSSSddd.', '.dddoSSSddd....', '...dddddee.....'],
  ['.....iiii......', '...iiIIIIrr....', '..iIIsSIIrrrk..', '.iIIsSSIrrrkrk.', '.rIIIsIrrkkrrk.', '.krrIrrrkrrskk.', '..kkrrkkrrskk..', '....kkkkkkk....'],
  ['.......iii.....', '....iiiIIIr....', '...iIIrrIISsr..', '..iIIrkrIIssrk.', '..rIIrrkrIIrrk.', '...krrIIrrrkk..', '....kkkkkkk....'],
  ['...iiiii.......', '..iIIIIIrrr....', '.iIrkrIIIIrrk..', '.rIIrIIsSIrrrk.', '.krIIIsSsrrkkk.', '..kkrrrrrkkk...', '....kkkkk......'],
  ['..........ss...', '.ss.....ssSd...', '..sSss.sSSSd...', '..dSSSoSSSSd...', '...dSSSSSSd.rr.', '....dddSdd.r...', '......eoerrr...'],
  ['...ssssssss....', '..sbBbdbBbds...', '..sBbbdBbb.....', '.sddddddds.r...', '.sbbBdbbBdsr...', 'sbBbbdBbds.....', 'sssssssss......'],
]
export const SHAPE_INKS: Readonly<Record<string, RGB>> = { s: STEEL[4], S: STEEL[3], d: STEEL[1], e: STEEL[0], o: STEEL[1], b: hex('#2f5fb0'), B: hex('#7fc0f2'), r: RUST[2], i: RUST[4], I: RUST[3], k: RUST[1] }

/* A glass ball from deep to light, of plain water and with life in it. */
export const BALLS: Record<'water' | 'green', readonly RGB[]> = {
  water: [[28, 82, 138], [58, 138, 190], [120, 196, 224], [236, 250, 255]],
  green: [[30, 92, 84], [58, 146, 96], [126, 200, 108], [220, 250, 190]],
}
export const BALL_GLOW: Record<'water' | 'green', { r: number; c: RGB; a: number }> = { water: { r: 12, c: [140, 210, 255], a: 0.34 }, green: { r: 17, c: [150, 240, 130], a: 0.5 } }
/* How far under the middle of its glass the water stands. */
export const LEVEL = { full: -2, empty: 6.4 } as const
export const CORK = hex('#c8603a')

/* A jar of theirs with its painted band, a sheaf of what they have sown, and the fruit that beasts eat. */
export const WARES = {
  jar: ['...kkk...', '..aabbc..', '...abc...', '..aabbc..', '.aaabbbc.', '.wrwrwrw.', '.rwrwrwr.', '.aabbbbc.', '.abbbbcc.', '..bbbcc..', '...ccc...'],
  gourd: ['.....Lll...', '....L.lL...', '..PppPpPP..', '.ppPpppPPo.', 'pppPpppPPoo', 'ppPPppPPooo', 'pPPPpPPPooo', '.PPoPPPooo.', '..oooooo...'],
  sheaf: ['.y..y.y..y.', 'yYy.yYy.yYy', '.YyYyYyYyY.', '.yYyYyYyYy.', '..YyYyYyY..', '...gGgGg...', '...rrrrr...', '...GgGgG...', '..gGgGgGg..', '..G.gGg.G..'],
} as const
export const WARE_INKS: Readonly<Record<string, RGB>> = { k: hex('#5c4030'), a: hex('#f0b480'), b: hex('#c9794a'), c: hex('#8a4a30'), w: hex('#f6ead0'), r: hex('#a83c34'), y: hex('#ffe9a0'), Y: hex('#e6c266'), g: hex('#c89c48'), G: hex('#94703a'), p: hex('#f29ab4'), P: hex('#cf5c86'), o: hex('#93345f'), l: hex('#a4d65e'), L: hex('#5f9440') }
