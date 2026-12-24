/* How often the page looks which stars are rare (wall seconds), and how long it may look a frame (ms). */
export const READ_EVERY_S = 1
export const READ_SLICE_MS = 0.3
/* The gas a star goes through: at least so many clouds that lie this near (map units). */
export const GAS_NEAR = { reach: 40, least: 3 } as const
/* Fewer stars of its galaxy in gas than this, and none of them can stand out. */
export const PEERS_LEAST = 20
