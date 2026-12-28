import { hex, type RGB } from '../../base/math'
import type { Cause } from '../hurt.constants'

export const SIGN_INKS: Readonly<Record<string, RGB>> = { r: hex('#ff3a50'), w: hex('#ffffff'), y: hex('#ffd84a'), c: hex('#7af4ff'), s: hex('#aab2d0'), d: hex('#6a7298'), o: hex('#ff9a3c') }

/* What struck him, as a small picture: the three strokes of a claw, the ground he came down on, the wall he ran into, lightning, a torn cable that spits, a hand of metal that has him by the scruff. */
export const SIGNS: Readonly<Record<Cause, readonly string[]>> = {
  leap: ['..r...r...r', '..r...r...r', '.rr..rr..rr', '.rw..rw..rw', '.rw..rw..rw', '.r...r...r.', 'rr..rr..rr.', 'r...r...r..', 'r...r...r..'],
  fall: ['....www....', '....www....', '....www....', '..wwwwwww..', '...wwwww...', 'r...www...r', '.r...w...r.', 'sssssssssss', 'ddsddddsddd'],
  wall: ['........sss', '....w.r.sds', '....ww..sss', 'wwwwwww.dss', 'wwwwwwwwsss', 'wwwwwww.ssd', '....ww..sss', '....w.r.sds', '........sss'],
  bolt: ['.....yyyy..', '....yyyy...', '...yyyy....', '..yyyyyyy..', '.....yyy...', '....yyy....', '...yyy.....', '...yy......', '..yy.......'],
  grip: ['....sss....', '....sds....', '...sssss...', '..ss.s.ss..', '.ss..s..ss.', '.s...s...s.', '.s.r.s.r.s.', '.ss..r..ss.', '..s..r..s..'],
  cable: ['oo.........', '.oo........', '..oo...c...', '...oo.c...c', '....ss.cc..', '....sscwwcc', '......cwwc.', '.....c.cc..', '....c...c.c'],
}
/* The dark plate it stands on: so many cells round it, over his head by so many, beside him by so many, and it comes up in so many seconds. */
export const PLATE = { edge: 3, over: 29, beside: 17, comes: 0.14, goes: 0.3, ink: hex('#14101f'), rim: hex('#ff3a50'), a: 0.92 } as const

/* Where on him each mark is: over his soles, and how far to the side it is on. */
export const PLACES = { glass: { up: 14, side: 0 }, sleeve: { up: 8, side: 4 }, leg: { up: 3, side: -2 } } as const
/* What flies when it is struck: the inks of it, how many, how fast, how hard it falls, and the star it leaves for a moment. */
export const BURST = { bits: 14, pace: 46, up: 22, falls: 120, rays: 8, from: 3, to: 13, star: 0.28, glow: 15, light: 0.75 } as const
export const BURST_INKS: Readonly<Record<'glass' | 'sleeve' | 'leg', readonly RGB[]>> = {
  glass: [hex('#ffffff'), hex('#7af4ff'), hex('#0a1c28')],
  sleeve: [hex('#ff3a50'), hex('#ffffff'), hex('#1e1022')],
  leg: [hex('#ff3a50'), hex('#ffffff'), hex('#1e1022')],
}
/* He is thrown so many cells aside. */
export const THROWN = 3
/* The light that makes him whole: how wide it is as it goes up him and how high he is, and the small crosses that rise after it. */
export const WHOLE = { half: 8, high: 19, ink: hex('#ffe98a'), core: hex('#ffffff'), crosses: [[-9, 8, 0], [8, 12, 0.16], [-5, 17, 0.3], [6, 4, 0.42]], climbs: 12, cross: hex('#6dff9a'), edge: hex('#0f3a26') } as const
