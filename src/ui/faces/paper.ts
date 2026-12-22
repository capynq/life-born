import { FACE_H as H, FACE_W as W } from './faces.constants'

/* A flat picture of inks to draw a view on. */
export class Paper {
  readonly ink = new Uint8Array(W * H)

  put(x: number, y: number, ink: number): void {
    const [px, py] = [Math.round(x), Math.round(y)]
    if (px >= 0 && py >= 0 && px < W && py < H) {
      this.ink[py * W + px] = ink
    }
  }

  block(x0: number, y0: number, x1: number, y1: number, ink: number): void {
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        this.put(x, y, ink)
      }
    }
  }

  row(y: number, ink: number): void {
    this.ink.fill(ink, y * W, y * W + W)
  }

  /* Bands of ink from row y0 to y1, dithered where two meet; the last one fills the rest. */
  bands(inks: readonly number[], y0: number, y1: number): void {
    const step = (y1 - y0) / inks.length
    for (let y = y0; y < H; y++) {
      const band = Math.min(inks.length - 1, Math.floor((y - y0) / step))
      this.row(y, inks[band])
      if (band < inks.length - 1 && (y - y0) / step - band > 1 - 1 / step) {
        for (let x = 0; x < W; x += 2) {
          this.put(x, y, inks[band + 1])
        }
      }
    }
  }

  disc(cx: number, cy: number, radius: number, ink: number): void {
    for (let y = -radius; y <= radius; y++) {
      for (let x = -radius; x <= radius; x++) {
        if (x * x + y * y <= radius * radius + radius * 0.6) {
          this.put(cx + x, cy + y, ink)
        }
      }
    }
  }
}
