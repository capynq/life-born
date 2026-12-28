import type { RGB } from '../../base/math'

/* His line out in space, in cells and seconds. It bites up to `reach` from him, up to `far` once he drifts off, and no nearer than `near`; it can be drawn in to `least`, and to a mast as near as `mast`. `tug`: so fast it starts him toward what it bit. `in` and `out`: how fast W draws him in and S lets him out; with neither it draws him in by itself at `own` until so much of it is left, and not under `rests`. `swing`: how hard A and D push him round, `brakes` as hard against the way he goes. `most`: no faster. `eases`: how softly the reel takes hold. `miss`: how far a shot at nothing goes. */
export const LINE = { reach: 215, far: 320, near: 26, least: 15, mast: 5, tug: 46, in: 120, out: 85, own: 46, left: 0.55, rests: 58, swing: 62, brakes: 2.2, most: 250, eases: 5, miss: 190 } as const

/* So slow he takes hold of a mast that he has drawn himself up to, and so near. */
export const GRIPS = { near: 22, slow: 105 } as const

/* What the ring is on: looked for so often a second, and `calm` times while he has a hold, along so many rays. The way he looks counts by `keys` where a key says it, by `feet` where he stands, by `air` where he only floats. A mast is wanted before a bare hull; one that is ringed stays so until another is so much better. The old one is wanted before all where he looks its way; `wide`: so far about its shoulder the pointer is on it. On what holds, a rope shorter than `good` is worth less by `short`. */
export const AIM = { hz: 15, calm: 7, rays: 40, keys: 1.7, feet: 1.3, air: 0.5, mast: 0.5, scrap: 0.8, load: 0.45, grip: 0.35, rail: 0.4, guard: 0.12, wide: 9, hull: 1.9, led: 1.6, stays: 0.75, over: 18, up: 0.82, along: 0.57, clear: 3, good: 62, short: 2 } as const

/* From so far up a mast the pointer finds a place on it. */
export const MAST = { from: 0.3 } as const

/* He goes so fast that the view keeps him in its middle; while the line holds, so much of the middle is what it holds. */
export const VIEW = { fast: 105, held: 0.55 } as const

/* While what he could still bite is in reach, his own line saves him: the lamp waits for so long. */
export const SAVES_S = 6

/* What floats about a station outside: how many, how far from its mast and over its roof, how they strike, how hard one must be struck to break, how far one goes before it is given up, how one that is knocked whirls, how far one goes in the open before it is looked at again, and after how long a slow one moves that is farther than `wakes` from him. */
export const SCRAP = { many: 8, wide: 210, low: 62, high: 175, room: 9, back: 0.55, rubs: 0.92, him: 6, breaks: 150, slow: 7, home: 0.012, far: 900, tries: 40, own: 2.2, spin: 0.5, whirls: 0.03, open: 6, idle: 0.12, wakes: 40 } as const

/* Each kind: how large and how heavy it is beside him, who weighs 1. */
export const KINDS = { crate: { r: 8, mass: 0.9 }, panel: { r: 9, mass: 0.5 }, drum: { r: 7, mass: 0.7 }, girder: { r: 13, mass: 2.4 } } as const
export type Kind = keyof typeof KINDS
export const ORDER: readonly Kind[] = ['crate', 'panel', 'girder', 'drum', 'crate', 'panel', 'crate', 'drum']

/* Bits of light and of plate: how many a strike throws, and one thing that knocks on another, how fast, how long they last. */
export const BITS = { bite: 9, strike: 6, knock: 14, breaks: 16, pace: 70, lasts: 0.55, plates: 2.6, most: 90, skid: 0.022 } as const

/* What he swings from where he stands. `heaves`: so much harder with his feet on the hull. From `drags` on it pulls him along, by `slides` of that, and he leans against it, all of `leans` at `at`; harder than `at` for a while it tears his boots off and takes him along. `feels`: how soon he does. */
export const LIFTS = { heaves: 4.2, drags: 90, slides: 0.75, leans: 0.55, at: 620, feels: 7 } as const

/* What a crate is made of, once it is in pieces. */
export const PLATES: readonly RGB[] = [[196, 160, 104], [150, 160, 186]]

/* The line that lies about for him: so far from where he steps out, where its reel hangs from its hook, how far that sways, and how loose the rope is. */
export const FIND = { off: 26, reel: { x: 5, y: -25 }, sways: 1.6, loose: 5, points: 22, glow: 13 } as const
