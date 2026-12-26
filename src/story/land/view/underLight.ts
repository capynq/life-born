import type { RGB } from '../../base/math'
import type { Screen } from '../../base/screen'

/* So little is not seen. */
const LEAST = 0.03

/* The picture as it was before what stands on it was painted; one for the page. */
const behind = { px: new Uint32Array(0) }

/* Paints what stands on the ground, and dims it to the light of the hour: whatever has changed is taken down by `tint`. `rows`: where that is, if not all over. */
export function underLight(p: Screen, tint: RGB, paint: () => void, rows = { from: 0, to: Infinity }): void {
  if (Math.max(...tint.map((v) => Math.abs(v - 1))) < LEAST) {
    paint()
    return
  }
  const px32 = part(p, rows)
  if (behind.px.length < px32.length) {
    behind.px = new Uint32Array(Math.ceil(px32.length * 1.25))
  }
  const { px } = behind
  px.set(px32)
  paint()
  const [r, g, b] = tint.map((v) => Math.round(Math.min(1, v) * 256))
  for (let o = 0; o < px32.length; o++) {
    const c = px32[o]
    if (c !== px[o]) {
      px32[o] = (0xff000000 | ((((c >>> 16) & 255) * b >> 8) << 16) | ((((c >>> 8) & 255) * g >> 8) << 8) | ((c & 255) * r >> 8)) >>> 0
    }
  }
}

function part({ px32, h }: Screen, { from, to }: { from: number; to: number }): Uint32Array {
  const wide = px32.length / h
  return from <= 0 && to >= h ? px32 : px32.subarray(Math.max(0, from) * wide, Math.max(0, Math.min(h, to)) * wide)
}
