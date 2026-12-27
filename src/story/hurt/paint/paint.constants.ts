/* The crack from near: where on the glass it was struck, how wide a line of it is, each ray with its way, its length and how it bends, how many a small one has, where they bend, and how far off the ring is. */
export const WEB = {
  l: -0.2, u: 0.1, wide: 0.06, few: 3, knee: 0.55, ring: 0.3,
  rays: [[0.7, 0.62, 0.18], [2.3, 0.5, -0.22], [4.2, 0.6, 0.2], [5.5, 0.72, -0.16], [3.3, 0.5, 0.2], [1.5, 0.44, 0.1]],
} as const satisfies Readonly<Record<string, number | readonly (readonly [number, number, number])[]>>
/* A tear: how far along the limb, half as wide, its teeth, how much of that is dark, and it is seen only from before. */
export const TEAR = { at: 0.55, little: 0.2, large: 0.36, jags: 0.07, teeth: 9, edge: 0.62, front: -0.25 } as const
