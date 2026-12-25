import { hex, ramp, type RGB } from '../../base/math'
import { MIDDLE } from '../../land/ground/ground.constants'

/* The old ship: how far round her one walks, how far from the landing she lies and on which side, how many places are tried, and how much iron is left about her. */
export const HULK = { round: 33, far: 126, way: -2.72, tries: 24, plates: 5, at: { col: MIDDLE.col - 118, row: MIDDLE.row - 42, heading: 2.72 } } as const

/* Where the glass of her eye lies, from her middle; where that is no open ground, so many places are tried round her on so many rounds, each so much wider, so far from her plates and, if it can be, no further behind her. */
export const LENS_AT = { col: -39, row: 15, round: 24, rings: 5, step: 9, apart: 14, behind: 14 } as const

/* The sheet she is painted on, half her length and her thickness in cells, and how she has rolled. */
export const SHEET = { n: 120, half: 40, thick: 15, lean: 0.42, top: 21, foot: 2 } as const

export const RED = ramp('#24141c', '#4c2826', '#80452f', '#b0603a', '#d8905c')
export const PALE = ramp('#1f1a28', '#443c4a', '#756a74', '#a69a9a', '#d8cfc4')
export const GREY = ramp('#1a1826', '#332f40', '#585366', '#857d88', '#b0a8a8')
export const INSIDE = ramp('#0c0810', '#1a1018', '#2e1c22')
export const SHARD = hex('#3f737c')
export const RIM: RGB = [22, 12, 20]
export const SHADE: RGB = [30, 14, 26]

/* The sand that lies on her is the ground's own, in three lights. */
export const SAND_LIGHT = [0.5, 0.72, 0.95] as const
