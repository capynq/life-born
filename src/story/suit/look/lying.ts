import type { RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { paintCut } from '../../land/near/fineCut'
import { NearScreen } from '../../land/near/nearScreen'
import { CLOTHS, EYE_LIGHT, HIDE, SEAM, type Garb } from '../suit.constants'
import { ON_STAFF } from '../offer/offer.constants'
import { patchesOf } from '../suit'
import { inkOf } from './cloth'

interface Drawn {
  rows: readonly string[]
  inks: Readonly<Record<string, RGB>>
  id: string
}

/* A beast's face of hide, propped on its straps, looking at whoever comes. */
const MASK: Drawn = {
  id: 'mask',
  rows: ['.h.........h.', '.hh.......hh.', '.hHh.....hHh.', '.hhhhhhhhhhh.', 'hhhhhhhhhhhhh', 'heeehhhhheeeh', 'hhneehhheenhh', 'hhhhhhhhhhhhh', '.HhhhhnhhhhH.', '..HhhnnnhhH..', 'kk.HHhnhHH.kk', '.kk.......kk.'],
  inks: HIDE,
}
/* The same on the staff of one who hunted here long ago: his rope still hangs from it, and stones hold it up. */
const STAFF: Drawn = {
  id: 'staff',
  rows: ['......w......', '......W......', ...MASK.rows.slice(0, 10), '....rrwrr....', '.....rwWr....', '......wW.r...', '......wW.r...', '......wW.....', '......wW.....', '...bb.wW.....', '..bBBgwWggb..', '.gGGggGGggGg.', 'gGGGGgGGGGGGg'],
  inks: { ...HIDE, w: [150, 112, 74], W: [92, 66, 46], r: [214, 190, 140], b: [226, 218, 200], B: [150, 142, 130], g: [134, 134, 142], G: [84, 84, 96] },
}
/* A cloak folded over twice, tied with its cord: each letter is one of its patches. */
const FOLDED = ['...aaabbbcc....', '..aaaabbbccc...', '.saaaabbbcccs..', '.ddddseeessaaa.', 'dddddseeeesaaaa', 'ddddyyyyyyyyaaa', 'bbbbseeeesccccc', '.bbbsseeescccc.', '..BBBBCCCCDDD..'] as const
const CORD: RGB = [255, 226, 150]

const cloaks = new Map<number, Drawn>()

/* Made once for each cloak there is; `shape` holds its patches as digits. */
function cloakOf(shape: number): Drawn {
  const had = cloaks.get(shape)
  if (had !== undefined) {
    return had
  }
  const sewn = patchesOf(shape)
  const all = sewn.length === 0 ? [0] : sewn
  const of = (k: number, light: number): RGB => inkOf(all[k % all.length] % CLOTHS.length, light)
  const inks = { a: of(0, 0.12), b: of(1, 0), c: of(2, -0.12), d: of(3, 0.2), e: of(4, -0.05), B: of(1, -0.7), C: of(4, -0.7), D: of(2, -0.7), s: SEAM, y: CORD }
  const made = { id: `cloak${shape}`, rows: FOLDED, inks }
  cloaks.set(shape, made)
  return made
}

const DARK: RGB = [18, 14, 26]

/* `shine` 0 to 1 is how clearly it asks to be looked at. */
export function paintLyingSuit(p: Screen, garb: Garb, shape: number, X: number, Y: number, t: number, shine: number): void {
  const { rows, inks, id } = garb === 'cloak' ? cloakOf(shape) : shape === ON_STAFF ? STAFF : MASK
  const eyes = Y - rows.length + (garb === 'mask' && shape === ON_STAFF ? 9 : 7)
  const breath = 0.5 + 0.5 * Math.sin(t * 2.1)
  const [x0, y0] = [X - (rows[0].length >> 1), Y - rows.length + 2]
  p.glow(X, Y - 3, 19, garb === 'mask' ? EYE_LIGHT : CORD, 0.14 + 0.16 * shine * breath, 5)
  if (p instanceof NearScreen && p.fine > 1) {
    paintCut(p, id, { rows, inks, grain: 0.18, ragged: 0.25 }, x0, y0)
  } else {
    const at = (i: number, j: number): string => rows[j]?.[i] ?? '.'
    for (let j = -1; j <= rows.length; j++) {
      for (let i = -1; i <= rows[0].length; i++) {
        const c = at(i, j)
        if (c !== '.') {
          p.ink(x0 + i, y0 + j, inks[c])
        } else if (at(i - 1, j) !== '.' || at(i + 1, j) !== '.' || at(i, j - 1) !== '.' || at(i, j + 1) !== '.') {
          p.ink(x0 + i, y0 + j, DARK, 0.7)
        }
      }
    }
  }
  if (garb === 'mask') {
    for (const side of [-1, 1]) {
      p.glow(X + side * 4, eyes, 5, EYE_LIGHT, 0.3 + 0.25 * breath, 4)
    }
  }
}
