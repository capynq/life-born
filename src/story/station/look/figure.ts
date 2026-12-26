import type { RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { INKS, OUTLINE } from '../../land/pilot/pilot.constants'

/* Four times as large with its corners kept, so that a small figure can be turned and stays itself. */
function doubled(rows: readonly string[]): string[] {
  const out: string[] = []
  rows.forEach((row, j) => {
    let a = ''
    let b = ''
    for (let i = 0; i < row.length; i++) {
      const [c, up, left, right, down] = [row[i], rows[j - 1]?.[i] ?? '.', row[i - 1] ?? '.', row[i + 1] ?? '.', rows[j + 1]?.[i] ?? '.']
      a += (left === up && left !== down && up !== right ? up : c) + (up === right && up !== left && right !== down ? right : c)
      b += (down === left && down !== right && left !== up ? left : c) + (right === down && right !== up && down !== left ? down : c)
    }
    out.push(a, b)
  })
  return out
}

const BIG = new WeakMap<readonly string[], string[]>()

/* A figure of letters about its own middle, turned by `turn`; `left` looks the other way, `g` is how large it is. */
export function paintFigure(s: Screen, rows: readonly string[], x: number, y: number, turn: number, left: boolean, g = 1): void {
  const big = BIG.get(rows) ?? doubled(doubled(rows))
  BIG.set(rows, big)
  const [w, h] = [rows[0].length, rows.length]
  const [c, n] = [Math.cos(turn), Math.sin(turn)]
  const at = (i: number, j: number): string => {
    const u = (i * c + j * n) / g
    const v = (-i * n + j * c) / g
    return big[Math.floor((v + h / 2) * 4)]?.[Math.floor(((left ? -u : u) + w / 2) * 4)] ?? '.'
  }
  const out = Math.ceil(Math.hypot(w, h) / 2) + 1
  const [X, Y] = [Math.round(x), Math.round(y)]
  for (let j = -out; j <= out; j++) {
    for (let i = -out; i <= out; i++) {
      const q = at(i + 0.01, j + 0.01)
      if (q !== '.') {
        const k: RGB = INKS[q]
        s.set(X + i, Y + j, k[0], k[1], k[2])
      } else if (at(i - 0.99, j) !== '.' || at(i + 1.01, j) !== '.' || at(i, j - 0.99) !== '.' || at(i, j + 1.01) !== '.') {
        s.ink(X + i, Y + j, OUTLINE, 0.62)
      }
    }
  }
}
