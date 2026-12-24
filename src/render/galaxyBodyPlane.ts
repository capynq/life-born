/* Where the light of galaxies' bodies is laid (LB-140): cells of CLOUD_FACTOR art pixels, three numbers each. A body lays only the cells whose x + y is even, like the dark squares of a chess board, and fillBetween makes the rest. */
export interface BodySink {
  readonly width: number
  readonly height: number
  /* Adds a row's light, `count` cells from `from` on with one left out between each two; `row` holds three numbers a cell. */
  layBodyRow(y: number, from: number, count: number, row: Float32Array, tint: readonly number[]): void
}

export function addBodyRow(body: Float32Array, width: number, y: number, from: number, count: number, row: Float32Array, tint: readonly number[]): void {
  const start = (y * width + from) * 3
  const [r, g, b] = tint
  for (let i = 0; i < count; i++) {
    const o = start + 6 * i
    body[o] += row[3 * i] * r
    body[o + 1] += row[3 * i + 1] * g
    body[o + 2] += row[3 * i + 2] * b
  }
}

/* A box of cells, its last row and column within it. */
export interface CellBox {
  x0: number
  y0: number
  x1: number
  y1: number
}

/* The cells between the ones laid: each the middle of its neighbours. Only those of `box`, when the light is known to lie in it. */
export function fillBetween(body: Float32Array, w: number, h: number, box?: Readonly<CellBox>): void {
  const x0 = box?.x0 ?? 0
  const x1 = box?.x1 ?? w - 1
  const y1 = box?.y1 ?? h - 1
  for (let y = box?.y0 ?? 0; y <= y1; y++) {
    for (let x = x0 + ((x0 + y + 1) & 1); x <= x1; x += 2) {
      const o = (y * w + x) * 3
      const left = x > 0 ? o - 3 : o + 3
      const right = x < w - 1 ? o + 3 : left
      const up = y > 0 ? o - w * 3 : o + w * 3
      const down = y < h - 1 ? o + w * 3 : up
      for (let k = 0; k < 3; k++) {
        body[o + k] = (body[left + k] + body[right + k] + body[up + k] + body[down + k]) / 4
      }
    }
  }
}
