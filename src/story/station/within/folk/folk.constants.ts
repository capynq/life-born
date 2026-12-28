import { hex, type RGB } from '../../../base/math'
import { stuffOf } from '../../../land/near/figure/stuff'
import { PLACES } from '../places.constants'

/* How much larger than one of a village they are drawn, so that they are as tall as he is. */
export const MUCH = 1.3
/* So many live here. */
export const MANY = 6
/* How fast they walk and float, in cells a second, how far one stride takes them, and how soon a limb is where it is to be. */
export const PACE = { walks: 17, floats: 21, stride: 9.4, limbs: 7, turns: 8, lies: 3.4, calm: 0.45 } as const
/* One nearer than this is looked at, from so near he is greeted, and so near nobody stands in his way. */
export const MEETS = { looks: 46, greets: 34, room: 11, againS: 45, waveS: 1.9, hopS: 0.55, eatS: 3.2, showS: 3.4, bubble: 19 } as const
/* From how near two of them mind each other; one who stands leans so far out of the way, one who gives way goes so much slower and so many cells nearer to the wall behind. */
export const PASSES = { near: 19, leans: 5, slows: 0.55, back: 3 } as const
/* A lamp is out: how long they look up at it, when one of them goes, and how soon his hand has it lit. */
export const LAMPS = { upS: 2.2, waitS: 4.5, handS: 0.8 } as const
/* Where the well begins and ends for one who floats across it, and how high the way over goes. */
export const CROSS = { from: 181, to: 237, high: 27 } as const

export type Act = 'tend' | 'stir' | 'eat' | 'sleep' | 'gaze' | 'type' | 'mend' | 'steer' | 'play' | 'stand' | 'light'
/* Where there is something to do: at which column, on what height, which way one faces there, and how long at least and at most. */
export interface Post { act: Act; x: number; y: number; left: boolean; least: number; most: number }

export const FLOORS = 44
const { bunk, seats, bench, chair, stove } = PLACES
export const POSTS: readonly Post[] = [
  { act: 'tend', x: 175, y: FLOORS, left: true, least: 12, most: 22 },
  { act: 'eat', x: seats[0].x, y: FLOORS, left: false, least: 14, most: 30 },
  { act: 'eat', x: seats[1].x, y: FLOORS, left: true, least: 14, most: 30 },
  { act: 'stir', x: stove.x - 13, y: FLOORS, left: false, least: 10, most: 20 },
  { act: 'sleep', x: (bunk.x0 + bunk.x1) / 2, y: bunk.y, left: true, least: 40, most: 70 },
  { act: 'gaze', x: bench.x0 + 8, y: FLOORS, left: false, least: 12, most: 26 },
  { act: 'gaze', x: bench.x1 - 8, y: FLOORS, left: true, least: 12, most: 26 },
  { act: 'type', x: chair.x, y: FLOORS, left: false, least: 24, most: 50 },
  { act: 'mend', x: 283, y: FLOORS, left: true, least: 16, most: 30 },
  { act: 'play', x: 208, y: -26, left: false, least: 16, most: 30 },
  { act: 'stand', x: 253, y: FLOORS, left: false, least: 6, most: 12 },
  { act: 'stand', x: 357, y: FLOORS, left: true, least: 6, most: 14 },
  { act: 'light', x: 64, y: FLOORS, left: true, least: 1.6, most: 2 },
  { act: 'light', x: 241, y: FLOORS, left: false, least: 1.6, most: 2 },
]
/* Where one floats and plays. */
export const PLAY = POSTS.findIndex((k) => k.act === 'play')
/* The last of them are at the switches: there one goes only when a lamp is out. */
export const LIT_AT = { living: 12, bridge: 13 } as const
/* Where each of them is when he comes in for the first time: nobody at the same thing as another, and two at one table. */
export const FIRST: readonly number[] = [1, 2, 0, 7, 8, 9]

/* Of what colours their hair is: some as at home, some dyed as they please, all of it bright enough for a dark room. */
export const HAIRS: readonly RGB[] = [[196, 98, 52], [244, 206, 112], [116, 70, 48], [214, 220, 236], [92, 78, 118], [104, 164, 160]]
export const SKIN: readonly RGB[] = [[255, 214, 176], [236, 172, 122], [198, 130, 86], [250, 196, 150]]
export const EYE = stuffOf([hex('#1b1218'), hex('#1b1218'), hex('#241820'), hex('#2e2028'), hex('#3a2a32')])
export const IRON = stuffOf([hex('#55535c'), hex('#6e6b75'), hex('#8e8a94'), hex('#aba8b2'), hex('#cfccd6')])
export const BREAD = stuffOf([hex('#8a4f24'), hex('#b8702f'), hex('#dc9440'), hex('#f4b458'), hex('#ffd98a')])
/* How the face lies on the head, by how far it leans from straight ahead. */
export const FACE = { hair: 0.52, side: 0.98, from: -0.05, eye: 0.4, wide: 0.2, up: 0.05, high: 0.32, blink: 0.07, skull: 1.16 } as const
export const LINE = 0xff1c1420
/* What they look like with the lamps out. */
export const NIGHT = { ink: 0xff3a2418, much: 0.5 } as const
export const SHEET = { wide: 17, high: 27, low: 9 } as const
/* What lies over one who sleeps: how long and how high. */
export const COVER = { long: 15, high: 5, every: 3.4 } as const
export const PUFF: RGB = [220, 230, 255]

/* About what height over his soles one leans over, by his middle or by his hands, and how far a head is from there. */
export const TILTS = { middle: 9, hands: 14, far: 24 } as const
