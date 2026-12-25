import { hex, type RGB } from '../base/math'

/* So many cells of a rock's own ground go to one step of space, as one sees it who hangs on it. */
export const OWN = 11.5

/* The family of great rocks in an asteroid belt: so many, their half-widths in cells of their own ground, how far apart they go along the belt and to its sides in space, how fast they turn by themselves, and how many of them carry a seam. */
export const FAMILY = { count: 6, least: 236, more: 74, apart: 96, aside: 58, spin: [0.07, 0.1], seams: 2 } as const

/* Among them the view comes closer: so many cells to a step of space, within so far of one of them, for whoever goes no faster than that. */
export const KIN = { zoom: 2.35, near: 120, far: 230, slow: 170, fast: 300, eager: 1.4, still: 0.6, creep: 62 } as const

/* Close by one the view sinks to it: distances from its side in steps of space, paces in steps a second. */
export const APPROACH = { far: 42, near: 7, fast: 34, past: 80, eager: 1.7 } as const
/* While she is free the view goes no nearer than this, and looks between her and the rock. */
export const FREE = { near: 0.82, ship: 0.62 } as const
export const CALM = { far: 40, near: 10, pace: 15 } as const

/* She comes to rest so far from its side. Her hooks hold when she is this slow beside it, slower for weaker hooks; then she swings round to where they hold, in so many seconds and so many more for each part of the way round. She has to leave so far before they take her again. */
export const CATCH = { rests: 4.6, slow: 8, overS: 1.5, roundS: 0.75, again: 9 } as const

/* How soon a rock she comes to turns that side up, at most so fast. */
export const RIGHTS = { eager: 1.1, most: 0.75, drawn: 2.2 } as const

/* The rock's hard side for the ship: her own half-width in steps of space, what is left of her pace, and from which on it hurts. */
export const KNOCK = { half: 3.2, back: 0.3, hurts: 26, heavy: 0.55 } as const

/* Where the rock's middle stands under the picture's, when she hangs on it. */
export const UNDER = 222

/* The picture turns with the rock: once round in so many seconds, and so softly it begins. */
export const DAY = { overS: 60, beginsS: 3.5 } as const

/* For calm eyes it does not turn, and the star stands here. */
export const NOON = -0.95

/* Her hooks are so long on their way, and the inks of their cables. */
export const THROW_S = 0.35
export const CABLE = { dark: [96, 104, 132] as RGB, light: [150, 158, 186] as RGB, tip: [196, 204, 226] as RGB } as const

/* While she hangs there: what lets go, and what is his way out. */
export const KEYS = { away: ['KeyW', 'KeyA', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'], out: ['KeyE', 'KeyS', 'ArrowDown'] } as const

/* She stands so far beside the middle of the ground and so high over it; he steps out so far from her. */
export const STAND = { x: -44, up: 45, out: 32, hooks: 33 } as const

/* The far star on its round: how wide and how high that is, how large it is, its light on the stone, and how far it keeps from the picture's upper edge. */
export const STAR = { wide: 326, high: 186, r: 7, glow: 118, z: 0.24, under: 40, ink: [255, 255, 250] as RGB } as const

/* A piece in open space, in its steps: how near the ship takes it, how gently she has to come, how far it goes from its rock. */
export const STRAY = { reach: 6, gentle: 24, far: 62, slows: 0.35, comesS: 0.45 } as const

/* What a rich rock bears, as shares of its half-width: where lumps lie open, where a slab may lie, how thick that is, and how close together the places of a seam are. */
export const LODES = { at: [-0.62, 0.16, 0.56], slab: [[0.26, 0.47], [-0.53, -0.34]], deep: 17, step: 2.4 } as const

/* The forms of a lump: its middle radius, and how much and how it goes in and out. */
export const RIMS = [
  { r: 15, by: [0.2, 0.12, 0.05], turn: [0.4, 1.9, 0.6] },
  { r: 14, by: [-0.24, 0.1, 0.06], turn: [0.9, 4.1, 2.2] },
  { r: 15, by: [0.08, 0.2, 0.05], turn: [2.3, 0.4, 4] },
  { r: 14, by: [0.16, -0.16, 0.08], turn: [5.2, 2.6, 1.1] },
] as const
/* A small piece of one. */
export const CRUMB = 7

export const HUES: readonly RGB[] = [[132, 126, 140], [148, 118, 104], [112, 124, 146], [168, 158, 154]]
export const ORE = { dark: hex('#5e3a30'), mid: hex('#b87240'), light: hex('#ffc987'), glow: [255, 176, 96] as RGB } as const
export const FIRE = { hot: [255, 246, 214] as RGB, warm: [255, 164, 72] as RGB, cool: [150, 62, 40] as RGB, light: [255, 178, 104] as RGB } as const

/* The view goes a little with him, and no farther. */
export const LOOK = { follow: 0.3, most: 90, lost: 0.55, eager: 1.8 } as const

/* One picture goes over into the other in so many seconds, as she hangs on and as she lets go. */
export const OVER_S = 0.7

/* The lamps out there: the one on her flank and that of his helmet. */
export const LAMPS = { ship: { x: 18, y: 16, z: 16, r: 96, c: [255, 214, 160] as RGB, a: 0.85 }, helm: { x: 5, y: -6, z: 13, r: 54, c: [226, 236, 255] as RGB, a: 0.95 } } as const

/* How fine a rock is held for afar, from which size on the fine one is wanted, and how near she is when that is made. */
export const MASTERS = { far: 0.25, fine: 0.33, near: 170 } as const
