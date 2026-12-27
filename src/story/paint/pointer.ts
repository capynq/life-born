import { TAU, type RGB } from '../base/math'
import type { Screen } from '../base/screen'

const HAND: RGB = [244, 246, 255]
const HELD: RGB = [255, 211, 90]
const EDGE: RGB = [8, 10, 20]

/* The mouse: a small open cross, golden while its button is held. `much`: how much of it is seen, less while it does not lead or is on what is too far. */
export function paintPointer(s: Screen, x: number, y: number, held: boolean, much = 1): void {
  if (much <= 0) {
    return
  }
  const i = Math.floor(x)
  const j = Math.floor(y)
  const c = held ? HELD : HAND
  for (let n = 2; n <= 5; n++) {
    const ink = n === 5 ? EDGE : c
    const a = (n === 5 ? 0.6 : 0.9) * much
    s.ink(i + n, j, ink, a)
    s.ink(i - n, j, ink, a)
    s.ink(i, j + n, ink, a)
    s.ink(i, j - n, ink, a)
  }
}

/* The ring that opens where one clicked; `f` runs from 0 to 1 and it is gone. */
export function paintMark(s: Screen, x: number, y: number, f: number): void {
  const r = 3 + f * 5
  for (let k = 0; k < 40; k++) {
    s.add(Math.round(x + Math.cos((k / 40) * TAU) * r), Math.round(y + Math.sin((k / 40) * TAU) * r), 255, 226, 150, (1 - f) * 0.9)
  }
}
