/* A hide's marks, by how far it leans up: under what the belly shows, from where a saddle lies; how many bands there are and how broad; how large a spot is. A shell's rim, its upper ring and its seams. */
export const COAT = { belly: -0.42, bands: 4.5, band: 0.3, spot: 0.085, saddle: 0.2, rim: 0.06, under: -0.2, top: 0.66, seam: 0.055 } as const

/* A stride's half and how high a foot comes, for each cell of its leg, in a walk and in a run; how much its trunk goes up and down, and tips. */
export const STEPS = { walk: 0.34, run: 0.72, lift: 0.2, lifts: 0.34, bob: 0.25, leaps: 1.1, tips: 0.13 } as const

/* When in a stride each leg goes, hind left, hind right, fore left, fore right: in a walk and in a run. */
export const BEATS = { walk: [0, 0.5, 0.25, 0.75], run: [0, 0.12, 0.5, 0.62] } as const

/* The young: how large, how much larger its head is for that, how much longer its legs. */
export const YOUNG = { much: 0.56, head: 1.32, leg: 1.12 } as const

/* Its eye: how large, how far out, up and ahead on the head. */
export const EYE_AT = { r: 0.25, out: 0.76, up: 0.26, ahead: 0.42, shine: 0.1 } as const

/* The sheet: cells to each side, over the feet and under them. */
export const ROOM = { wide: 23, high: 32, low: 7 } as const

/* The hair that stands up on its back: so many tufts, from so far behind its middle to so far ahead, by its length, how tall, how far they lean back and how wide. */
export const HACKLES = { many: 6, from: -0.25, to: 0.95, tall: 2.5, afar: 1.7, back: 0.9, wide: 0.75 } as const
