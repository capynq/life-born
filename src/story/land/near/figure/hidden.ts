import type { Here } from '../../here'

/* What the ground hides of a figure that stands in `row`, its middle over the cell (x, low): asked once a cell, for the points of a `Puppet`. Behind leaves every other point of it still shows. */
export function hiddenBy(here: Here, x: number, low: number, row: number): (a: number, b: number, i: number, j: number) => boolean {
  const known = new Map<number, number>()
  return (a, b, i, j) => {
    const col = Math.floor(a + 0.5)
    const down = Math.floor(b)
    const key = col * 64 + down
    let much = known.get(key)
    if (much === undefined) {
      much = !here.hides(x + col, low + down, row) ? 0 : here.leafy(x + col, low + down) ? 1 : 2
      known.set(key, much)
    }
    return much === 2 || (much === 1 && ((i + j) & 1) === 0)
  }
}
