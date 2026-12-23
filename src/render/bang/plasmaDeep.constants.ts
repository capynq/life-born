/* The plasma once it fills the screen: soft bright gas behind, a darker veil in front, a few great swirls and short wisps along the flow. */

/* When it takes over from the burst's boiling, in seconds. The threads fade to nothing at the middle of it and come back as wisps. */
export const DEEP = { from: 1.75, to: 2.6, swap: 0.5 } as const

/* The gas goes on streaming out after space has slowed: its own size is exp(-depth e^(-t / settle)) of its last. */
export const STREAM = { depth: 1.5, settle: 3.4, easeFrom: 8.5, restAt: 11.5 } as const

/* The bright layer: sizes in cells of the roll, how strongly the great and the small shapes show, and the quiet places between the small ones. */
export const GLOW = { tilePerCell: 6.5, bend: 0.1, great: 0.12, small: 0.08, late: 0.72, lateFrom: 3, lateTo: 6, smallTimes: 3, quietFrom: -0.5, quietTo: 1.1, driftX: 0.016, driftY: 0.011 } as const

/* The veil streams slower than what it covers. `per` is its tiles a box. */
export const VEIL = { depth: 1.1, settle: 5, per: 1, from: 0.1, to: 1.9, dark: 0.17, bend: 0.06, driftX: 0.022, driftY: 0.03 } as const

/* Great swirls: places round the origin in boxes, reach in boxes, turn in radians and how it grows. */
export const EDDIES = { count: 3, spanX: 0.36, spanY: 0.22, reach: [0.2, 0.34], turn: [1.9, 3.1], growS: 5, early: 0.35 } as const

/* Wisps: faint everywhere the gas moves, sharp where two flows meet. */
export const WISPS = { faint: 0.16, meet: 0.95, meetWidth: 0.16, meetFrom: 0.35, meetTo: 1.2, lift: 0.07 } as const

/* The gas's mean over the screen is held at `mean`, read at `across` by `down` places, so a screen of few great shapes cools as evenly as one of many. */
export const LEVEL = { mean: -0.06, across: 14, down: 9 } as const
