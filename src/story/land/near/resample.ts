import { clamp } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { NearScreen } from './nearScreen'

/* For each column, or row, of the picture: the first of two points of the sheet, and how much of 256 the second one counts. */
interface Steps {
  at: Int32Array
  share: Int32Array
}

const stepsOf = (): Steps => ({ at: new Int32Array(0), share: new Int32Array(0) })

/* `wide`: how many points of the picture one of the sheet is. Where that is more than one, a point keeps its colour up to its rim and only there runs into the next. */
function lay(s: Steps, n: number, all: number, from: number, wide: number): void {
  if (s.at.length !== n) {
    s.at = new Int32Array(n)
    s.share = new Int32Array(n)
  }
  const sharp = Math.max(1, wide)
  for (let i = 0; i < n; i++) {
    const v = from + (i + 0.5) / wide - 0.5
    const k = clamp(Math.floor(v), 0, all - 2)
    s.at[i] = k
    s.share[i] = Math.round(256 * clamp((v - k - 0.5) * sharp + 0.5))
  }
}

const cols = stepsOf()
const rows = stepsOf()

/* Lays the sheet over the whole picture, its cells `z` points of the picture wide and the place (fx, fy) of it, in cells, at the picture's corner. */
export function resample(from: NearScreen, to: Screen, z: number, fx: number, fy: number): void {
  const { fine, wide, high, px32: src } = from
  const { w, h, px32: out } = to
  if (z === fine) {
    copy(from, to, Math.round(fx * fine), Math.round(fy * fine))
    return
  }
  lay(cols, w, wide, fx * fine, z / fine)
  lay(rows, h, high, fy * fine, z / fine)
  const { at, share } = cols
  for (let j = 0; j < h; j++) {
    const top = rows.at[j] * wide
    const v = rows.share[j]
    const row = j * w
    for (let i = 0; i < w; i++) {
      const o = top + at[i]
      const a = src[o]
      const b = src[o + 1]
      const c = src[o + wide]
      const d = src[o + wide + 1]
      if (a === b && c === d && a === c) {
        out[row + i] = a
        continue
      }
      const u = share[i]
      const wd = (u * v) >> 8
      const wb = u - wd
      const wc = v - wd
      const wa = 256 - u - wc
      const rb = ((Math.imul(a & 0xff00ff, wa) + Math.imul(b & 0xff00ff, wb) + Math.imul(c & 0xff00ff, wc) + Math.imul(d & 0xff00ff, wd)) >>> 8) & 0xff00ff
      const g = ((Math.imul(a & 0xff00, wa) + Math.imul(b & 0xff00, wb) + Math.imul(c & 0xff00, wc) + Math.imul(d & 0xff00, wd)) >>> 8) & 0xff00
      out[row + i] = 0xff000000 | rb | g
    }
  }
}

/* Point by point as it is. */
function copy({ wide, high, px32: src }: NearScreen, { w, h, px32: out }: Screen, left: number, top: number): void {
  const x = clamp(left, 0, wide - w)
  for (let j = 0; j < h; j++) {
    const o = clamp(top + j, 0, high - 1) * wide + x
    out.set(src.subarray(o, o + w), j * w)
  }
}
