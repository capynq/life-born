import type { Facing } from '../land/pilot/pilot.constants'
import { MARK, MARKS, type Mark } from './hurt.constants'
import type { Marked } from './hurts'

/* Over the rows of him, from a row and a column on: a letter an ink, a dot leaves what is there. */
type Patch = readonly [row: number, col: number, rows: readonly string[]]

/* A small and a large mark, on each side of him, in blocks that are still seen when he is twenty cells high: his glass gone dark with a white crack in it, the shell split behind, cloth torn open to the red lining. The sleeve is the arm that holds no lamp. */
const LOOK: Record<Facing, Record<Mark, readonly [Patch, Patch]>> = {
  front: {
    glass: [[2, 5, ['.Xx.', 'XxXX', 'xXX.']], [1, 2, ['....X..', '.XXxXX.', 'XXXxxXX', 'XXxXXxX', '.xXXXX.', 'X......']]],
    sleeve: [[9, 8, ['tTT', 'TTt']], [8, 8, ['.tt', 'tTT', 'TTT', 'TTT', 'tt.']]],
    leg: [[14, 2, ['tTT', 'TTt']], [13, 2, ['.tt', 'TTT', 'TTT', 'tTt']]],
  },
  side: {
    glass: [[2, 6, ['.Xx.', 'XxXX', 'xXX.']], [1, 5, ['..X..', '.XxXX', 'XXxxX', 'XxXXx', '.XXXX', '..X..']]],
    sleeve: [[9, 4, ['tTT', 'TTt']], [8, 4, ['tt..', 'TTTt', 'TTTT', 'tTTT', '.tt.']]],
    leg: [[15, 2, ['.TTTt', '..tt.']], [14, 2, ['.tttt', 'TTTTT', 'TTTTT']]],
  },
  back: {
    glass: [[2, 5, ['..X', 'XX.', 'X.X']], [1, 4, ['...X', 'X.XX', '.XX.', '.XXX', 'XX..', 'X...']]],
    sleeve: [[9, 0, ['TTt', 'tTT']], [8, 0, ['.tt', 'TTt', 'TTT', 'TTT', '.tt']]],
    leg: [[14, 6, ['TTt', 'tTT']], [13, 6, ['tt.', 'TTT', 'TTT', 'tTt']]],
  },
}
/* Bent down over his knees the same places are so many rows and columns further on. */
const BENT: Record<Facing, Record<Mark, readonly [number, number]>> = {
  front: { glass: [1, 0], sleeve: [0, 0], leg: [-2, 0] },
  side: { glass: [0, 1], sleeve: [-1, 1], leg: [-3, 0] },
  back: { glass: [6, 0], sleeve: [0, 0], leg: [-3, 0] },
}

/* 0, 1 for a small one and 2 for a large one. */
export const sizeOf = ({ marks }: Marked, k: Mark): 0 | 1 | 2 => (marks[k] <= 0 ? 0 : marks[k] < MARK.small ? 1 : 2)

/* The rows of him with what is torn and cracked; only where there is cloth or glass. */
export function marked(rows: readonly string[], face: Facing, hurts: Marked | null, bent = false): readonly string[] {
  if (hurts === null || MARKS.every((k) => hurts.marks[k] <= 0)) {
    return rows
  }
  const out = [...rows]
  for (const k of MARKS) {
    const size = sizeOf(hurts, k)
    if (size === 0) {
      continue
    }
    const [row, col, patch] = LOOK[face][k][size - 1]
    const [down, on] = bent ? BENT[face][k] : [0, 0]
    patch.forEach((inks, n) => {
      const j = row + down + n
      const from = col + on
      out[j] &&= [...out[j]].map((was, i) => (was === '.' ? was : overOf(inks[i - from], was))).join('')
    })
  }
  return out
}

const overOf = (ink: string | undefined, was: string): string => (ink === undefined || ink === '.' ? was : ink)

const KEPT = new WeakMap<readonly string[], Map<string, readonly string[]>>()

/* The same for rows that are always the same ones: made once for each way he can be hurt. */
export function markedOnce(rows: readonly string[], face: Facing, hurts: Marked | null): readonly string[] {
  const key = hurts === null ? '000' : MARKS.map((k) => sizeOf(hurts, k)).join('')
  if (key === '000') {
    return rows
  }
  const all = KEPT.get(rows) ?? new Map<string, readonly string[]>()
  KEPT.set(rows, all)
  const made = all.get(key) ?? marked(rows, face, hurts)
  all.set(key, made)
  return made
}
