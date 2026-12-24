/* A small picture as a data URL, one canvas pixel per art pixel (CSS scales it with crisp edges), from its rows of colours; an undefined pixel stays clear. Empty where there is no document or no 2D canvas. */
export function pixelDataUrl(w: number, h: number, colourAt: (x: number, y: number) => string | undefined): string {
  if (typeof document === 'undefined') {
    return ''
  }
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  /* Kept in memory: reading a picture back from the graphics card costs milliseconds each. */
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (ctx === null) {
    return ''
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const hex = colourAt(x, y)
      if (hex !== undefined) {
        ctx.fillStyle = hex
        ctx.fillRect(x, y, 1, 1)
      }
    }
  }
  return canvas.toDataURL()
}
