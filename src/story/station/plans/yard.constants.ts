/* The living yard, in its own cells: 0 is where its entry meets the third deck of the house. */
export const BOX = { left: -340, top: -650, w: 2020, h: 910 } as const
export const DOCK = { x: -262, y: -55, len: 84, out: -224, sole: -17 } as const

/* The decks of the house, one over another, from where to where and how thick; the shaft that runs through all of them. */
export const DECKS = [{ y: -224, r: 52, x0: 46, x1: 398 }, { y: -112, r: 52, x0: 0, x1: 420 }, { y: 0, r: 52, x0: 0, x1: 420 }, { y: 112, r: 52, x0: 40, x1: 372 }] as const
export const SHAFT = { x: 208, r: 28, top: -330, foot: 196 } as const
/* What the decks narrow to at their ends, over so many cells. */
export const NOSE = { len: 18, share: 0.62 } as const

/* The slip: its posts, its upper and its lower way, and how thick they are. */
export const SLIP = { posts: [500, 780, 1060, 1340, 1620], up: -312, down: 224, half: 15, from: 420, low: 372, to: 1634 } as const
/* The bridge from the roof of the house to the ribs, and the one under the hall. */
export const BRIDGE = { x0: 390, x1: 514, y: -224, half: 15 } as const
export const UNDER = { x0: 372, x1: 512, y: 150, half: 15 } as const
export const TUBE = { x0: 420, x1: 512, r: 17 } as const
/* The way up from the lower way, round the first post: a step on its outer side, then the tube on its inner, a step again, and the bridge to the roof. None is over the one before it. */
export const STEPS = [{ x0: 512, x1: 548, y: 94 }, { x0: 512, x1: 544, y: -128 }] as const
/* The lamps of that way, each on a small stand. */
export const UPWARD = [{ x: 545, y: 82 }, { x: 480, y: -29 }, { x: 541, y: -140 }, { x: 511, y: -251 }] as const

/* The ship on the slip: from her nose at the left to her tail, as thick as `r` at most, with a rib every so many cells. */
export const HULL = { x0: 560, x1: 1500, y: -44, r: 168, rib: 47, bays: 20 } as const
/* All that is hers lies in there. */
export const SHIP_BOX = { left: 548, top: -222, w: 1074, h: 356 } as const

export const MAST = { x0: 208, y0: -346, x1: 236, y1: -632 } as const
/* Their sign: on a flag at the mast, and by the door. */
export const FLAG = { x: 240, y: -628, w: 128, h: 92, px: 7 } as const
export const SIGN = { x: 62, y: 0 } as const

/* Its door is lit and shut: there is no way in yet. */
export const DOORS = [{ x0: -78, x1: -78, y0: -37, y1: -11 }] as const

/* Where one still walks as if the ground were under him; beyond it there is nothing to hold him. */
export const HOLD = { x0: -320, y0: -470, x1: 1650, y1: 214 } as const

export const LOADS = { fuel: { x: 1604, y: -336 } } as const

export const VIEW = { eyes: { x: 680, y: -190 }, near: { x: 92, y: 4 }, lamp: { x: -80, y: -47 }, small: { x: -100, y: -58 }, wayOut: { x: -90, y: -12 }, aimed: { x: 900, y: 300 } } as const
