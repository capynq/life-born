import { BAYER, clamp } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Here } from '../../land/here'
import { DAWN } from '../danger.constants'

const N = DAWN.steps + 1
/* What the light of a rock makes of a colour, step by step: red gains, blue sinks. */
const red = new Uint32Array(N * 256)
const green = new Uint32Array(N * 256)
const blue = new Uint32Array(N * 256)
for (let q = 0; q < N; q++) {
  const a = q / DAWN.steps
  for (let v = 0; v < 256; v++) {
    red[q * 256 + v] = clamp(v * (1 + 0.12 * a) + (255 - v) * 0.3 * a, 0, 255)
    green[q * 256 + v] = Math.floor(clamp(v * (1 - 0.16 * a) + (255 - v) * 0.09 * a, 0, 255)) << 8
    blue[q * 256 + v] = (0xff000000 | (Math.floor(clamp(v * (1 - 0.52 * a), 0, 255)) << 16)) >>> 0
  }
}
const WIDE = 4096
const across = new Float32Array(WIDE)
/* Where in those lists each point of a row looks: four rows of dither, made again only when the light has sunk by a part of a step. */
const looks = new Uint16Array(WIDE * 4)
const PART = 1 / 16

/* A second dawn: all the picture lit warm, most on the side where the rock is, in dithered steps. `much` 0 to 1. */
export function paintDawn(p: Screen, here: Here, at: { x: number; y: number }, much: number): void {
  if (much < 0.02) {
    return
  }
  const { fine, px32 } = p
  const w = p.w * fine
  const h = p.h * fine
  const x = here.x(at.x) * fine
  const y = here.flat(at.y) * fine
  const most = DAWN.steps * much
  for (let i = 0; i < w; i++) {
    across[i] = most * (1 - 0.62 * Math.min(1, Math.abs(i - x) / (w * 0.75)))
  }
  let sunk = -1
  for (let j = 0; j < h; j++) {
    const part = Math.round((most * 0.2 * Math.min(1, Math.abs(j - y) / h)) / PART)
    if (part !== sunk) {
      sunk = part
      look(w, part * PART)
    }
    const row = (j & 3) * WIDE
    for (let i = 0, o = j * w; i < w; i++, o++) {
      const k = looks[row + i]
      if (k !== 0) {
        const c = px32[o]
        px32[o] = blue[k | ((c >>> 16) & 255)] | green[k | ((c >>> 8) & 255)] | red[k | (c & 255)]
      }
    }
  }
}

function look(w: number, down: number): void {
  for (let j = 0; j < 4; j++) {
    for (let i = 0; i < w; i++) {
      looks[j * WIDE + i] = clamp(Math.floor(across[i] - down + BAYER[j * 4 + (i & 3)]), 0, DAWN.steps) << 8
    }
  }
}
