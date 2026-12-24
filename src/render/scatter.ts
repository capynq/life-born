/* An order of dithering with no lattice in it, for light so thin that single pixels of it stand alone: each new pixel goes where the ones before it have left the most room. A tile of SCATTER pixels a side, joined at its edges. */
export const SCATTER = 32
const CELLS = SCATTER * SCATTER
const NEAR = 6
const SPREAD = 4.5

const tile = new Float32Array(CELLS)
const crowd = new Float32Array(CELLS)
const taken = new Uint8Array(CELLS)
let made = 0
let next = 0

/* Places some more pixels of the tile. */
export function stepScatter(pixels: number): void {
  const mask = SCATTER - 1
  for (const end = Math.min(CELLS, made + pixels); made < end; made++) {
    tile[next] = (made + 0.5) / CELLS
    taken[next] = 1
    const x = next % SCATTER
    const y = Math.floor(next / SCATTER)
    for (let j = -NEAR; j <= NEAR; j++) {
      for (let i = -NEAR; i <= NEAR; i++) {
        crowd[((y + j) & mask) * SCATTER + ((x + i) & mask)] += Math.exp((-i * i - j * j) / SPREAD)
      }
    }
    let least = Number.POSITIVE_INFINITY
    for (let k = 0; k < CELLS; k++) {
      const o = (k * 389 + made * 167) % CELLS
      if (taken[o] === 0 && crowd[o] < least) {
        least = crowd[o]
        next = o
      }
    }
  }
}

/* The share of light from which each pixel of the tile is laid. */
export function scatterTile(): Float32Array {
  stepScatter(CELLS)
  return tile
}
