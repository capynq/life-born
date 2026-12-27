import { hex } from '../../base/math'

/* His soles where they hold him: how they glow as he stands, how much brighter at each step and as he comes down, how soon that dies, and how wide. */
export const SOLES = { c: hex('#6fd8ff'), rests: 0.34, step: 0.5, lands: 0.6, dies: 7, r: 7, half: 4 } as const
/* What his jets blow: how far from his middle it begins and how long it is. */
export const JETS = { c: hex('#d6ecff'), from: 6, long: 6 } as const
/* How high he comes off the floor at each step where he weighs a little, in cells. */
export const LIGHT_STEP = 1.6

/* Dust in the rooms, seen only in the beam of his lamp: one grain for so many cells, how bright, how fast it sinks where it weighs a little, how much faster as the weight comes, and how far it sways. */
export const DUST = { c: hex('#ffe9c4'), per: 300, a: 0.62, sinks: 1.6, rains: 46, sways: 3 } as const

/* The one dark room. A lamp on its wall is dark for a while, dim for a while, and stutters: how long each mood goes on, how often a second it may change then, how bright it is in each, and how it falls. */
export const GLOOM = { c: hex('#ff9a5a'), moodS: 2.7, beats: 2.2, dark: 0.3, dim: 0.62, calm: 0.4, low: 0.34, high: 0.85, r: 46, z: 13, glow: 16 } as const
/* What comes down through his beam in there: every so many seconds, so far before him, how fast it sinks, and how it sways. */
export const FLUTTERS = { is: 'page', everyS: 9, ahead: 46, sinks: 11, sways: 8, slow: 1.7, r: 5 } as const
