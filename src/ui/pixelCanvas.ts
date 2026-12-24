const solids = new Map<string, readonly [number, number, number] | null>()

/* A colour as red, green and blue when it is opaque, null when it lets something through. The canvas reads the string, so any CSS colour means here what it means to fillRect. */
function solidOf(ctx: CanvasRenderingContext2D, colour: string): readonly [number, number, number] | null {
  let ink = solids.get(colour)
  if (ink === undefined) {
    ctx.fillStyle = colour
    const read = String(ctx.fillStyle)
    const n = parseInt(read.slice(1), 16)
    ink = read.startsWith('#') ? [n >> 16, (n >> 8) & 255, n & 255] : null
    solids.set(colour, ink)
  }
  return ink
}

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
  /* The opaque pixels go up in one write (a fillRect each cost many milliseconds for the first shields); a see-through one is still filled, so its blend is the canvas's own. */
  const picture = ctx.createImageData(w, h)
  const through: { x: number; y: number; colour: string }[] = []
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const colour = colourAt(x, y)
      if (colour === undefined) {
        continue
      }
      const ink = solidOf(ctx, colour)
      if (ink === null) {
        through.push({ x, y, colour })
        continue
      }
      const at = (y * w + x) * 4
      picture.data[at] = ink[0]
      picture.data[at + 1] = ink[1]
      picture.data[at + 2] = ink[2]
      picture.data[at + 3] = 255
    }
  }
  ctx.putImageData(picture, 0, 0)
  for (const { x, y, colour } of through) {
    ctx.fillStyle = colour
    ctx.fillRect(x, y, 1, 1)
  }
  return canvas.toDataURL()
}
