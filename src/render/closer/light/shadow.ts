import { FORE, type Field } from '../land/field'
import type { Sun } from './sun'

/* How high a unit of ground height shows in picture pixels, seen as aslant as FORE says. */
const LIFT = Math.sqrt(1 - FORE * FORE)
const NONE = -32000

/* The height below which each cell lies in shade: the field swept once from the side the light comes from, each cell taking the shade of the one before it a little lower. Past the field's edge the land goes on as it is at the edge. */
export function castShade(f: Field, sun: Sun, out: Int16Array): void {
  const flat = Math.hypot(sun.x, sun.y)
  if (flat < 1e-3) {
    out.fill(NONE)
    return
  }
  const dx = sun.x / flat
  const dy = (sun.y / flat) * FORE
  const fall = (sun.z / flat) * LIFT
  if (Math.abs(dx) >= Math.abs(dy)) {
    alongRows(f, dx, dy, fall, out)
  } else {
    alongColumns(f, dx, dy, fall, out)
  }
}

function alongRows(f: Field, dx: number, dy: number, fall: number, out: Int16Array): void {
  const { w, h, top } = f
  const lean = dy / Math.abs(dx)
  const drop = Math.hypot(1, lean / FORE) * fall
  const step = dx > 0 ? -1 : 1
  const first = dx > 0 ? w - 1 : 0
  for (let j = 0; j < h; j++) {
    out[j * w + first] = NONE
  }
  for (let k = 1; k < w; k++) {
    const i = first + step * k
    const shift = Math.round(k * lean) - Math.round((k - 1) * lean)
    const lower = Math.round(k * drop) - Math.round((k - 1) * drop)
    for (let j = 0; j < h; j++) {
      const over = j + shift
      const from = over < 0 ? 0 : over >= h ? h - 1 : over
      const c = j * w + i
      const b = from * w + i - step
      const a = top[b] > out[b] ? top[b] : out[b]
      out[c] = a - lower
    }
  }
}

function alongColumns(f: Field, dx: number, dy: number, fall: number, out: Int16Array): void {
  const { w, h, top } = f
  const lean = dx / Math.abs(dy)
  const drop = Math.hypot(1 / FORE, lean) * fall
  const step = dy > 0 ? -1 : 1
  const first = dy > 0 ? h - 1 : 0
  out.fill(NONE, first * w, first * w + w)
  for (let k = 1; k < h; k++) {
    const j = first + step * k
    const shift = Math.round(k * lean) - Math.round((k - 1) * lean)
    const lower = Math.round(k * drop) - Math.round((k - 1) * drop)
    for (let i = 0; i < w; i++) {
      const over = i + shift
      const from = over < 0 ? 0 : over >= w ? w - 1 : over
      const c = j * w + i
      const b = (j - step) * w + from
      const a = top[b] > out[b] ? top[b] : out[b]
      out[c] = a - lower
    }
  }
}
