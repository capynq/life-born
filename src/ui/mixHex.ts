/* A colour a share `t` of the way from one hex colour to another. */
export function mixHex(from: string, to: string, t: number): string {
  const a = parseInt(from.slice(1), 16)
  const b = parseInt(to.slice(1), 16)
  let out = 0
  for (const shift of [16, 8, 0]) {
    const u = (a >> shift) & 255
    const v = (b >> shift) & 255
    out |= Math.round(u + (v - u) * t) << shift
  }
  return `#${out.toString(16).padStart(6, '0')}`
}
