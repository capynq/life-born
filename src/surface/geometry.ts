export function unitDirection(col: number, row: number, cols: number, rows: number, out: Float64Array): void {
  const lat = Math.PI / 2 - ((row + 0.5) * Math.PI) / rows
  const lon = -Math.PI + ((col + 0.5) * 2 * Math.PI) / cols
  const cl = Math.cos(lat)
  out[0] = cl * Math.cos(lon)
  out[1] = Math.sin(lat)
  out[2] = cl * Math.sin(lon)
}
