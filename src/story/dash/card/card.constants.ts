import type { RGB } from '../../base/math'

/* The card of a gauge or a part, in cells: to the left what it is for and its name, to the right what fills it. */
export const CARD = { x: 3, y: 3, w: 31, h: 31, name: 36 } as const
/* On its stage: where what helps stands, where the gauge does, and how far apart the bits are that go over. */
export const FILL = { from: 12, to: 43, y: 20, bits: 5, lasts: 3.4, apart: 0.07, rise: 9 } as const
/* How strongly it comes and goes, for calm eyes too. */
export const CARD_EAGER = 9

export const WORLDS: Record<'drop' | 'leaf' | 'plate' | 'bands', RGB> = {
  drop: [92, 168, 222],
  leaf: [116, 186, 104],
  plate: [186, 128, 98],
  bands: [232, 186, 128],
}
/* How bright a small world is from its lit side to its dark one. */
export const SUNLIT = [1, 0.74, 0.46] as const
/* The look that finds out what helps: where the ship or the pilot stands, what the light lies on, and the key. */
export const LOOK = { ship: { x: 12, y: 30 }, pilot: { x: 12, y: 36 }, world: { x: 41, y: 13, r: 10 }, stone: { x: 41, y: 17, r: 7 }, key: { x: 51, y: 31 }, stoneInk: [150, 134, 128] as RGB, worldInk: [150, 168, 204] as RGB } as const
export const SUN_INK: RGB = [255, 222, 130]
export const BITS: Record<'drop' | 'leaf' | 'sun' | 'bands', RGB> = {
  drop: [150, 214, 255],
  leaf: [168, 240, 128],
  sun: [255, 214, 120],
  bands: [255, 190, 110],
}
export const BREATH_INK: RGB = [196, 232, 240]
export const GOOD: RGB = [150, 236, 190]
export const MOON: RGB = [214, 216, 228]

/* On a ground: seconds the pointer rests on a part before its card opens, how near it has to be, how far off what helps is lit, and the ring round that. */
export const GROUND_CARD = { rests: 0.3, near: 9, lit: 190, looks: 0.5, over: 40, ring: 9 } as const
