import { hex } from '../../../base/math'

/* The old one, in cells from its soles, looking to the right; y goes down. Where its legs and arms begin, the far one first, and where its neck does. */
export const JOINTS = { hips: [{ x: 1, y: -10 }, { x: -3, y: -10 }], arms: [{ x: 3, y: -18 }, { x: -1, y: -18 }], neck: { x: 4, y: -19 } } as const
/* As it stands: where its lamp is, before its middle and over its soles, and how high its shoulders are. */
export const HEAD_AT = { x: 8, y: 23, shoulder: 18 } as const
/* Its middle, about which the shell is bent, and how far that leans when it walks and when it bears. */
export const SHELL = { x: -1, y: -14.5, rx: 7.4, ry: 6.8, bend: 0.42, leans: 0.1 } as const
/* How long the two parts of its legs and of its arms are. */
export const BONES = { leg: [5.5, 5.5], arm: [8.5, 9] } as const
/* The head: how far from the neck its middle is; its cap, the ring over that, the glass under it; how far the lamp goes about in it, and how far it is held out when it is lifted off. */
export const HEAD = { off: 5, ring: 3, cap: { y0: -4.5, y1: -2.5, half: 4.6 }, glass: { half: 4.1, mid: 0.2, y1: 3.6 }, goes: 1.9, lifts: { x: 4, y: -4.6 } } as const
/* A stride: how far apart its feet come, how high one is lifted, how far its hands swing, how much it sinks. */
export const STRIDE = { long: 16, wide: 4, lift: 2.6, swing: 3, sinks: 1 } as const
/* Where its hands hang from it when they do nothing, far and near. */
export const HANGS = [{ x: 7, y: -3.5 }, { x: 3, y: -2.5 }] as const
/* The sheet it is put together on, as wide to the left as to the right: it is turned about in it. */
export const SHEET = { left: -18, top: -35, w: 37, h: 38 } as const
/* So long one drawing of it stands. */
export const SHEET_S = 0.03
/* And the one it lies on. */
export const LAIN = { left: -26, top: -36, w: 53, h: 39 } as const
/* How much of its own colour it has in the dark, and what looks up more of it; how much its own lamp shows of it, how black its house is where no lamp falls, and how much of his lamp its light shell takes, or it would be all white close by. */
export const SEEN = { least: 0.42, up: 0.26, own: 0.6, reach: 22, black: 0.4, his: 0.5 } as const
/* The thin light of its lamp along what of it looks up or out: so much on top, at the sides, and on its legs; those begin so high over its soles. */
export const RIM = { top: 0.85, side: 0.5, legs: 0.3, from: -9, dark: [4, 5, 10] } as const
/* The wall right behind it, which is the darker for it: so far about its middle, and so much. */
export const SHADE = { y: -15, rx: 27, ry: 25, much: 0.72, core: 0.45 } as const
/* What still burns in its chest: where on the shell, how it breathes, and how it stands still for eyes that want that. */
export const CHEST = { x: 3.4, y: 0.4, c: [255, 160, 72], core: [255, 222, 160], glow: 9, least: 0.35, everyS: 5.6, calm: 0.75 } as const
/* The sheet for what of a chore moves, and how long that takes to fall out of order again. */
export const THING = { left: -10, top: -28, w: 20, h: 29, undoesS: 26 } as const
/* Its light on a cell: so much on every one it falls on, so much of the wall it shows, and near the lamp more. How long the dust still glimmers, and how much; and how thin the round of a noise is on the wall. */
export const LIGHT_OF = { wash: 0.12, full: 330, least: 0.5, near: 0.4, trail: 0.2, trailS: 7, ring: 0.75 } as const
/* His legs as they drift out from behind a thing: from where, how long, the upper and the lower one with how much shorter it is and how far its foot rises, and the colours of suit and boots with the light on them and without. */
export const LEGS = {
  from: 5, long: 9, boot: 3,
  each: [{ y: -8, less: 2, up: 2 }, { y: -4, less: 0, up: 1 }],
  suit: { lit: hex('#ffffff'), dark: hex('#7c86a0') }, under: { lit: hex('#c6cedc'), dark: hex('#545c76') }, boots: { lit: hex('#e08a4c'), dark: hex('#5e4238') },
} as const
/* He behind a thing, so that one always knows where he is: how dark it is there, the thin line about him, and what his visor still shows. */
export const HIDDEN = { shade: 0.75, half: 9, line: hex('#8fb4d8'), much: 0.62, glass: hex('#9ff4f0'), shine: 0.85, glow: 9 } as const
