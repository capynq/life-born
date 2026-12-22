/* The stars the peoples hold in one scene, as columns on screen: each people's in one run, lower ids first, the ended last. */
export interface HeldStars {
  n: number
  x: Float32Array
  y: Float32Array
  /* The drawn disc's radius, and the radius of its swarm's plates (0 for none). */
  core: Float32Array
  plate: Float32Array
  /* How far its ground has come in or gone, 0 to 1. */
  grown: Float32Array
  civ: Int32Array
  id: Int32Array
  hue: Uint8Array
  tone: Uint8Array
  flags: Uint8Array
}

export const HELD = { capital: 1, rebel: 2, war: 4, ended: 8 } as const

const columns = (size: number): Omit<HeldStars, 'n'> => ({
  x: new Float32Array(size),
  y: new Float32Array(size),
  core: new Float32Array(size),
  plate: new Float32Array(size),
  grown: new Float32Array(size),
  civ: new Int32Array(size),
  id: new Int32Array(size),
  hue: new Uint8Array(size),
  tone: new Uint8Array(size),
  flags: new Uint8Array(size),
})

export function emptyHeld(): HeldStars {
  return { n: 0, ...columns(0) }
}

export function roomFor(held: HeldStars, n: number): HeldStars {
  return held.x.length >= n ? held : { n: 0, ...columns(Math.max(n, held.x.length * 2, 64)) }
}
