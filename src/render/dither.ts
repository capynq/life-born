export const BAYER4 = new Float32Array(
  [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16),
)

export function bayer(x: number, y: number): number {
  return BAYER4[(y & 3) * 4 + (x & 3)]
}

export function ditherPick(a: number, b: number, t: number, x: number, y: number): number {
  return t > bayer(x, y) ? b : a
}

export function rampIndex(ramp: readonly number[], t: number, x: number, y: number): number {
  const clamped = t < 0 ? 0 : t > 1 ? 1 : t
  const last = ramp.length - 1
  const s = clamped * last
  const i = Math.floor(s)
  if (i >= last) {
    return ramp[last]
  }
  return ditherPick(ramp[i], ramp[i + 1], s - i, x, y)
}
