import { ramp, type RGB } from '../../base/math'
import { CRACK, DARK, FOG, GLASS, HOLE, PATCH, POD, RUST, SHELL, SOOT } from '../../paint/ship.constants'

/* The inks of the ship seen from near, each from its dark side to the lit one. The last ones shine by themselves. */
export const SUIT = ramp('#4c5272', '#7f86a6', '#b3b9d2', '#e6e4ea', '#fffaf0')
export const RING = ramp('#5a2418', '#9a3f24', '#e8743a', '#ff9f5e', '#ffd2a0')
export const VISOR = ramp('#0f3644', '#1f6a7c', '#3fa8b4', '#8ff0e6', '#f4fff6')
export const EMBER = ramp('#1a0a10', '#4a1418', '#b8371c', '#ff8a34', '#ffe2a0')
export const PANEL = ramp('#0a1418', '#123038', '#2b7a78', '#86e6c8', '#f0fff0')

export const MATERIALS = [SHELL, POD, RUST, DARK, HOLE, PATCH, SOOT, GLASS, FOG, CRACK, SUIT, RING, VISOR, EMBER, PANEL] as const
/* A place where there is nothing: one sees through. */
export const NOTHING = 255
export const EMBERS_AT: number = MATERIALS.indexOf(EMBER)
export const PANEL_AT: number = MATERIALS.indexOf(PANEL)

/* How many tones there are from dark to lit, and steps of the cold light on her far edge. */
export const TONES = 16
export const RIMS = 4
export const COLD_EDGE: RGB = [92, 122, 206]
/* The light of the young universe: gold from the fire at first, then the pale rose of the clouds. */
export const FIRST_LIGHT: RGB = [255, 214, 150]
export const LATE_LIGHT: RGB = [255, 236, 226]

/* Half her length is one. The dome over the pilot, and the hull's height against its width. */
export const DOME = { u: 0.36, a: 0.25, b: 0.19, z: 0.185, high: 0.185, deep: 0.2 } as const
export const FLAT = 0.7

/* The rest of her the same way: the hull from its end to its nose; the pods, each about its middle, from end to end and turned a little; the wing, from its root out, thinner toward its tip and its back edge; the rods of the torn strut, each from one place to the other, so thick; the engine's bells; the pilot in his seat and his head. */
export const HULL = { from: -0.88, to: 0.98 } as const
export const PODS = { wide: 0.145, blunt: 2.4, flat: 0.95, left: { at: [-0.36, -0.62, -0.01], from: -0.42, to: 0.42 }, right: { at: [-0.42, 0.62, -0.01], from: -0.34, to: 0.34 } } as const
export const WING = { root: -0.2, out: 0.38, back: -0.52, front: 0.1, sweeps: { back: 0.14, front: 0.62 }, thick: 0.075, edge: 0.004 } as const
export const RODS = [
  { a: [-0.3, 0.3, 0], b: [-0.3, 0.55, 0], r: 0.036 },
  { a: [-0.55, 0.2, 0], b: [-0.55, 0.55, 0], r: 0.028 },
  { a: [-0.3, 0.42, 0.02], b: [-0.55, 0.36, -0.01], r: 0.012 },
] as const
/* `heat`: how much each still glows; a bell is `throat` as wide at its root and inside it by `inner` narrower. */
export const BELLS = [
  { at: [-0.72, -0.62, 0], r: 0.075, long: 0.12, heat: 0.12 },
  { at: [-0.79, 0, 0], r: 0.115, long: 0.16, heat: 1 },
  { at: [-0.7, 0.62, 0], r: 0.066, long: 0.1, heat: 0.45 },
] as const
export const BELL = { throat: 0.62, inner: 0.9 } as const
export const PILOT = { at: [DOME.u - 0.1, 0, 0.06], size: [0.075, 0.125, 0.085], headAt: [DOME.u - 0.065, 0, 0.205], head: 0.088 } as const

/* How finely each piece is made: its fields along and about it, the points of its skin the same way, and how many of those lie in half her length. */
export const GRAIN = {
  hull: { mesh: [30, 32], skin: [512, 512, 300] },
  left: { mesh: [14, 16], skin: [220, 180, 262] },
  right: { mesh: [14, 16], skin: [180, 180, 262] },
  wing: { mesh: [9, 7], skin: [180, 120, 310] },
  rod: { mesh: [3, 8], skin: [64, 24, 240] },
  bell: { mesh: [4, 16], skin: [40, 80, 260] },
  tub: { mesh: [8, 20], skin: [100, 200, 300] },
  suit: { mesh: [8, 14], skin: [64, 96, 300] },
  head: { mesh: [10, 16], skin: [96, 160, 300] },
  dome: { mesh: [12, 28], skin: [340, 720, 680] },
} as const

/* How she tumbles, in turns of an angle: round and round, a lean that goes about her, and how far the pointer turns the view. */
export const TUMBLE = { round: 0.13, lean: 0.52, leans: 0.17, breathes: 0.21, first: 4.6, calms: 1.7, looks: 0.42, eager: 2.2, calmLean: 0.42 } as const

/* Where the light comes from: beside the viewer, by so much. */
export const LAMP_FROM = { front: 0.62, ambient: 0.16, much: 0.7, edge: 1.1 } as const

/* How strongly and how sharply her skin and her glass throw it back. */
export const SHINE = { skin: { much: 0.4, sharp: 14 }, glass: { much: 1.3, sharp: 90 } } as const

/* A wire hangs from the torn strut: its root, its bends, how wide it swings and in how many pieces it is drawn. */
export const WIRE = { root: [-0.3, 0.31, 0.04], bend: [-0.1, 0.62, 0.16], tip: [0.16, 0.84, 0.05], swing: 0.13, pieces: 18, every: 1.7, more: 1.7, flashS: 0.24, grains: 9, lifeS: 0.8 } as const

/* Smoke and embers out of the burnt engine. */
export const PUFFS = { count: 9, lifeS: 5.2, far: 0.8, root: [-0.92, 0, 0] } as const

/* What shines on her: the panel's light, a breath of it on the glass, the lamps that come on when she wakes, and the torn wire's spark. */
export const GLOW = { panel: [120, 236, 214], window: [255, 214, 140], ember: [255, 122, 52], smoke: [92, 82, 112], spark: [255, 232, 190] } as const satisfies Record<string, RGB>
export const LAMPS = [
  { at: [-0.3, -0.775, 0.02], ink: [255, 86, 70], beats: true },
  { at: [0.87, 0, 0.12], ink: [214, 244, 255], beats: false },
  { at: [-0.36, 0.77, 0.02], ink: [120, 255, 170], beats: true },
] as const satisfies readonly { at: readonly [number, number, number]; ink: RGB; beats: boolean }[]
export const CORD = { dark: [70, 26, 28], lit: [214, 104, 62], end: [255, 214, 150], thick: 0.0125, curl: 0.075, turns: 11 } as const satisfies { dark: RGB; lit: RGB; end: RGB; thick: number; curl: number; turns: number }
/* Her hull and its light are painted anew once a place on her has moved so many cells, and at least each so many seconds: between that nobody sees a difference. */
export const ANEW = { moved: 1.3, everyS: 0.05 } as const
/* How deep the eye sees her: the nearer of her parts are a little larger. */
export const DEEP = 0.16
