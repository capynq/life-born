import { TAU } from '../base/math'
import type { Screen } from '../base/screen'
import { POINTER_EDGE as EDGE, POINTER_INK, POINTERS, type PointerKind } from '../flight/point/pointer.constants'

/* A little picture about the pointer's place, with a dark rim so that it is seen on any ground. */
function picture(s: Screen, x: number, y: number, kind: Exclude<PointerKind, 'cross'>, lit: boolean, much: number): void {
  const rows = POINTERS[kind]
  const on = (i: number, j: number): boolean => rows[j]?.[i] === '#'
  const [w, h] = [rows[0].length, rows.length]
  const [x0, y0] = [x - Math.floor(w / 2), y - Math.floor(h / 2)]
  for (let j = -1; j <= h; j++) {
    for (let i = -1; i <= w; i++) {
      if (on(i, j)) {
        s.ink(x0 + i, y0 + j, POINTER_INK[lit ? 'closed' : kind], 0.95 * much)
      } else if (on(i - 1, j) || on(i + 1, j) || on(i, j - 1) || on(i, j + 1)) {
        s.ink(x0 + i, y0 + j, EDGE, 0.7 * much)
      }
    }
  }
}

/* The mouse: a small open cross, golden while its button is held, or what it would do where it lies. `much`: how much of it is seen, less while it does not lead or is on what is too far. */
export function paintPointer(s: Screen, x: number, y: number, held: boolean, much = 1, kind: PointerKind = 'cross'): void {
  if (much <= 0) {
    return
  }
  const i = Math.floor(x)
  const j = Math.floor(y)
  if (kind !== 'cross') {
    picture(s, i, j, kind, held, much)
    return
  }
  const c = POINTER_INK[held ? 'closed' : 'cross']
  for (let n = 2; n <= 5; n++) {
    const ink = n === 5 ? EDGE : c
    const a = (n === 5 ? 0.6 : 0.9) * much
    s.ink(i + n, j, ink, a)
    s.ink(i - n, j, ink, a)
    s.ink(i, j + n, ink, a)
    s.ink(i, j - n, ink, a)
  }
}

/* The ring that opens where one clicked, or `from` so far about a key that did nothing; `f` runs from 0 to 1 and it is gone. */
export function paintMark(s: Screen, x: number, y: number, f: number, from = 3): void {
  const r = from + f * 5
  const n = Math.round(40 * Math.max(1, from / 6))
  for (let k = 0; k < n; k++) {
    s.add(Math.round(x + Math.cos((k / n) * TAU) * r), Math.round(y + Math.sin((k / n) * TAU) * r), 255, 226, 150, (1 - f) * 0.9)
  }
}
