/* The turn of a direction, 0 to 1, near enough for the light outside a star (a thousandth) and several times faster than atan2. */
export function turnOf(x: number, y: number): number {
  const ax = Math.abs(x)
  const ay = Math.abs(y)
  const flat = ax > ay
  const q = flat ? ay / ax : ay === 0 ? 0 : ax / ay
  const part = q * (0.125 + 0.0435 * (1 - q))
  const first = flat ? part : 0.25 - part
  const upper = x < 0 ? 0.5 - first : first
  return y < 0 ? (1 - upper) % 1 : upper
}
