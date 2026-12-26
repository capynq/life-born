import { Screen } from '../../base/screen'

/* A picture made once from what the game itself paints, with how much of the ground shows through each cell. */
export interface Sprite {
  w: number
  h: number
  px: Uint8ClampedArray
}

const BLACK = 0xff000000
const WHITE = 0xffffffff

/* Painted on black and on white: where the two differ one sees through it. */
export function bake(w: number, h: number, paint: (p: Screen) => void): Sprite {
  const [dark, light] = [BLACK, WHITE].map((c) => {
    const s = new Screen()
    s.size(w, h, false)
    s.px32.fill(c)
    paint(s)
    return s.px
  })
  const px = new Uint8ClampedArray(w * h * 4)
  for (let o = 0; o < px.length; o += 4) {
    const a = 255 - Math.min(light[o] - dark[o], light[o + 1] - dark[o + 1], light[o + 2] - dark[o + 2])
    for (let c = 0; c < 3 && a > 0; c++) {
      px[o + c] = (dark[o + c] * 255) / a
    }
    px[o + 3] = a
  }
  return { w, h, px }
}

/* Laid with its middle at x, y; `a` 0 to 1. */
export function lay(s: Screen, { w, h, px }: Sprite, x: number, y: number, a = 1): void {
  const x0 = Math.round(x - w / 2)
  const y0 = Math.round(y - h / 2)
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const o = (j * w + i) * 4
      if (px[o + 3] > 0) {
        s.set(x0 + i, y0 + j, px[o], px[o + 1], px[o + 2], (px[o + 3] / 255) * a)
      }
    }
  }
}
