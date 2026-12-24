import { mixHex } from './mixHex'

function rowOf(value: number, max: number, h: number): number {
  return Math.round(h - 1 - (value / max) * (h - 2))
}

/* Whether the line would show no growth: never more than one star, or every point on one row. */
export function flatLine(values: readonly number[], peak: number, h: number): boolean {
  const top = Math.max(0, ...values)
  const max = Math.max(1, peak, top)
  return top <= 1 || values.every((value) => rowOf(value, max, h) === rowOf(values[0], max, h))
}

/* A tiny growth line of a civ's star count: a line in its hue over a dotted fill, the latest point in white. */
export function drawSparkline(canvas: HTMLCanvasElement, values: readonly number[], hue: string, peak: number): void {
  canvas.oncontextrestored = () => drawSparkline(canvas, values, hue, peak)
  const ctx = canvas.getContext('2d')
  if (ctx === null) {
    return
  }
  const w = canvas.width
  const h = canvas.height
  ctx.clearRect(0, 0, w, h)
  if (values.length === 0) {
    return
  }
  const max = Math.max(1, peak, ...values)
  const yOf = (v: number): number => rowOf(v, max, h)
  let prev = -1
  for (let x = 0; x < w; x++) {
    const v = values[Math.min(values.length - 1, Math.round((x / (w - 1)) * (values.length - 1)))]
    const y = yOf(v)
    if (max > 1.5) {
      ctx.fillStyle = mixHex(hue, '#000000', 0.55)
      for (let yy = y + 1; yy < h; yy++) {
        if ((x + yy) % 2 === 0) {
          ctx.fillRect(x, yy, 1, 1)
        }
      }
    }
    ctx.fillStyle = hue
    const top = prev < 0 ? y : Math.min(prev, y)
    const bottom = prev < 0 ? y : Math.max(prev, y)
    ctx.fillRect(x, top, 1, bottom - top + 1)
    prev = y
  }
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(w - 1, prev, 1, 1)
}
