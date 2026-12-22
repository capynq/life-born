import { C, PALETTE_RGB, PALETTE_SIZE } from './palette'

export interface PaletteMix {
  a: number
  b: number
  t: number
  err: number
}

const MIX_REACH_WEIGHT = 0.1

export function meanPaletteMix(pixels: Uint8Array, width: number, cx: number, cy: number, r: number): PaletteMix {
  const reach = Math.ceil(r)
  const rr = r * r
  let sr = 0
  let sg = 0
  let sb = 0
  let n = 0
  for (let y = cy - reach; y <= cy + reach; y++) {
    for (let x = cx - reach; x <= cx + reach; x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 > rr) {
        continue
      }
      const p = pixels[y * width + x] * 3
      sr += PALETTE_RGB[p]
      sg += PALETTE_RGB[p + 1]
      sb += PALETTE_RGB[p + 2]
      n++
    }
  }
  const best: PaletteMix & { score: number } = { a: C.void, b: C.void, t: 0, err: Number.POSITIVE_INFINITY, score: Number.POSITIVE_INFINITY }
  if (n === 0) {
    return best
  }
  const mr = sr / n
  const mg = sg / n
  const mb = sb / n
  const count = PALETTE_SIZE
  for (let a = 0; a < count; a++) {
    for (let b = a; b < count; b++) {
      const ar = PALETTE_RGB[a * 3]
      const ag = PALETTE_RGB[a * 3 + 1]
      const ab = PALETTE_RGB[a * 3 + 2]
      const vr = PALETTE_RGB[b * 3] - ar
      const vg = PALETTE_RGB[b * 3 + 1] - ag
      const vb = PALETTE_RGB[b * 3 + 2] - ab
      const len2 = vr * vr + vg * vg + vb * vb
      const t = len2 > 0 ? Math.min(1, Math.max(0, ((mr - ar) * vr + (mg - ag) * vg + (mb - ab) * vb) / len2)) : 0
      const err = Math.hypot(ar + t * vr - mr, ag + t * vg - mg, ab + t * vb - mb)
      const reach = (Math.hypot(ar - mr, ag - mg, ab - mb) + Math.hypot(PALETTE_RGB[b * 3] - mr, PALETTE_RGB[b * 3 + 1] - mg, PALETTE_RGB[b * 3 + 2] - mb)) / 2
      const score = err + MIX_REACH_WEIGHT * reach
      if (score < best.score) {
        best.a = a
        best.b = b
        best.t = t
        best.err = err
        best.score = score
      }
    }
  }
  return best
}
