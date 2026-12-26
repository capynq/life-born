import type { RGB } from '../../../../base/math'
import type { Screen } from '../../../../base/screen'
import { GLYPH, type Glyph } from './signs.constants'

export const sizeOf = ({ rows }: Glyph): { w: number; h: number } => ({ w: rows[0].length, h: rows.length })

/* A little picture about its middle, on a dark edge, each of its points so many cells wide; `one` draws all of it in a single colour. */
export function paintGlyph(p: Screen, { rows, c }: Glyph, x: number, y: number, a: number, scale = 1, one?: RGB): void {
  const x0 = Math.round(x - (rows[0].length * scale) / 2)
  const y0 = Math.round(y - (rows.length * scale) / 2)
  const { shade } = GLYPH
  const dark: RGB = [c[0] * shade, c[1] * shade, c[2] * shade]
  const at = (i: number, j: number): string => rows[j]?.[i] ?? '.'
  const ink = (i: number, j: number): [RGB, number] | null => {
    const k = at(i, j)
    if (k !== '.') {
      return [one ?? (k === 'o' ? GLYPH.light : k === 'x' ? dark : c), a]
    }
    return [at(i - 1, j), at(i + 1, j), at(i, j - 1), at(i, j + 1)].some((n) => n !== '.') ? [GLYPH.edge, a * GLYPH.edged] : null
  }
  for (let j = -1; j <= rows.length; j++) {
    for (let i = -1; i <= rows[0].length; i++) {
      const has = ink(i, j)
      for (let k = 0; has !== null && k < scale * scale; k++) {
        p.ink(x0 + i * scale + (k % scale), y0 + j * scale + Math.floor(k / scale), has[0], has[1])
      }
    }
  }
}
