import type { Slices } from './slices'

export interface Hydrology {
  filled: Float32Array
  downstream: Int32Array
  river: Uint8Array
  lake: Uint8Array
  playa: Uint8Array
}

export interface HydrologyOptions {
  eps: number
  playaEps: number
  riverMin: number
  lakeMinPrecip: number
}

const CELLS_A_SLICE = 1024
const UNVISITED = -2
const TERMINAL = -1

/* The rivers and lakes of a height map, in slices. */
export function* hydrologySlices(
  height: Float32Array,
  cols: number,
  rows: number,
  sea: Uint8Array,
  precip: Float32Array,
  riverOk: Uint8Array,
  lakeOk: Uint8Array,
  opts: HydrologyOptions,
): Slices<Hydrology> {
  const n = cols * rows
  const filled = new Float32Array(n)
  const downstream = new Int32Array(n).fill(UNVISITED)
  const order = new Int32Array(n)
  const heap = new Int32Array(n)
  let size = 0
  let count = 0

  const push = (i: number): void => {
    let k = size++
    while (k > 0) {
      const p = (k - 1) >> 1
      if (filled[heap[p]] <= filled[i]) {
        break
      }
      heap[k] = heap[p]
      k = p
    }
    heap[k] = i
  }

  const pop = (): number => {
    const top = heap[0]
    size--
    if (size > 0) {
      const last = heap[size]
      let k = 0
      for (;;) {
        let c = 2 * k + 1
        if (c >= size) {
          break
        }
        if (c + 1 < size && filled[heap[c + 1]] < filled[heap[c]]) {
          c++
        }
        if (filled[heap[c]] >= filled[last]) {
          break
        }
        heap[k] = heap[c]
        k = c
      }
      heap[k] = last
    }
    return top
  }

  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / cols)
    if (sea[i] === 1 || row === 0 || row === rows - 1) {
      filled[i] = height[i]
      downstream[i] = TERMINAL
      push(i)
    }
  }

  yield
  while (size > 0) {
    if (count % CELLS_A_SLICE === CELLS_A_SLICE - 1) {
      yield
    }
    const cur = pop()
    order[count++] = cur
    const row = Math.floor(cur / cols)
    const col = cur - row * cols
    for (let dr = -1; dr <= 1; dr++) {
      const r = row + dr
      if (r < 0 || r >= rows) {
        continue
      }
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) {
          continue
        }
        const nb = r * cols + ((col + dc + cols) % cols)
        if (downstream[nb] !== UNVISITED) {
          continue
        }
        downstream[nb] = cur
        filled[nb] = Math.max(height[nb], filled[cur])
        push(nb)
      }
    }
  }

  yield
  const river = new Uint8Array(n)
  const lake = new Uint8Array(n)
  const playa = new Uint8Array(n)
  const acc = new Float32Array(n)

  for (let i = 0; i < n; i++) {
    if (sea[i] === 1) {
      continue
    }
    acc[i] = precip[i]
    const depth = filled[i] - height[i]
    if (depth > opts.eps && lakeOk[i] === 1 && precip[i] >= opts.lakeMinPrecip) {
      lake[i] = 1
    } else if (depth > opts.playaEps) {
      playa[i] = 1
    }
  }

  yield
  for (let k = count - 1; k >= 0; k--) {
    const i = order[k]
    const p = downstream[i]
    if (p >= 0) {
      acc[p] += acc[i]
    }
  }

  yield
  for (let i = 0; i < n; i++) {
    if (sea[i] === 1 || lake[i] === 1 || riverOk[i] === 0 || acc[i] < opts.riverMin) {
      continue
    }
    const level = 1 + Math.floor(Math.log2(acc[i] / opts.riverMin))
    river[i] = Math.min(3, level)
  }

  return { filled, downstream, river, lake, playa }
}
