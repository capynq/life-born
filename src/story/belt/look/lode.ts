import { clamp, hash } from '../../base/math'
import type { Relief } from './relief'
import { rimAt, widest, type Form } from './rim'

interface Spot { x: number; y: number }
interface Lump extends Spot { form: Form }

/* Goes over each cell of a relief about a place of its ground. */
function about({ scale, w, h }: Relief, { x, y }: Spot, r: number, each: (o: number, u: number, v: number) => void): void {
  const cx = (w >> 1) + x * scale
  const cy = (h >> 1) + y * scale
  const reach = r * scale
  for (let j = Math.max(0, Math.floor(cy - reach)); j <= Math.min(h - 1, cy + reach); j++) {
    for (let i = Math.max(0, Math.floor(cx - reach)); i <= Math.min(w - 1, cx + reach); i++) {
      each(j * w + i, (i - cx) / scale, (j - cy) / scale)
    }
  }
}

const bowl = ({ form }: Lump): number => widest(form) * 1.1

/* How far out a place of it is, 1 at its rim. */
const within = (form: Form, u: number, v: number): number => Math.hypot(u, v) / rimAt(form, Math.atan2(v, u))

/* A lump of ore half out of the ground: broken faces, each with its own lean. */
export function layLode(m: Relief, at: Lump): void {
  about(m, at, widest(at.form), (o, u, v) => {
    const d = within(at.form, u, v)
    if (d > 1) {
      return
    }
    const r = widest(at.form)
    const face = Math.floor((u * 0.8 + v * 0.45 + 40) / 5) * 31 + Math.floor((v * 0.9 - u * 0.4 + 40) / 5) + Math.round(at.x) * 7
    m.put(o, (u / r) * 1.2 + (hash(face, 3) - 0.5) * 1.2, (v / r) * 1.2 + (hash(face, 4) - 0.5) * 1.2, hash(face, 6) < 0.3 ? 62 : -Math.round(clamp(0.45 + 0.6 * hash(face, 5) - d * 0.15, 0.2, 1.1) * 100))
  })
}

/* All there is of a relief where one leaves its bowl, to be laid back by `lie`. */
export function coverOf(m: Relief, at: Lump): Int8Array {
  const out: number[] = []
  about(m, at, bowl(at), (o) => out.push(...m.cells.subarray(o * 4, o * 4 + 4)))
  return Int8Array.from(out)
}

export function lie(m: Relief, at: Lump, was: Int8Array): void {
  let k = 0
  about(m, at, bowl(at), (o) => m.cells.set(was.subarray(k, k += 4), o * 4))
}

/* Where it was: a dark bowl, open to space above the ground there is now. */
export function scoopLode(m: Relief, at: Lump, top: (x: number) => number): void {
  const r = widest(at.form)
  about(m, at, bowl(at), (o, u, v) => {
    if (at.y + v < top(at.x + u)) {
      m.cells[o * 4 + 3] = 0
    } else if (m.cells[o * 4 + 3] !== 0 && within(at.form, u, v) <= 1.12) {
      m.put(o, (-u / r) * 1.4, (-v / r) * 1.4 - 0.3, 40 + Math.round(18 * hash(Math.round(u) * 7 + Math.round(v) * 131, 9)))
    }
  })
}
