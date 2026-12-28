import type { RGB } from '../../base/math'
import { sizeOf } from '../../hurt/look'
import { turnOf } from '../../land/pilot/nay'
import type { Pilot } from '../../land/pilot/pilot'
import type { Facing } from '../../land/pilot/pilot.constants'
import { HIDE } from '../suit.constants'

/* The mask over the head of the small drawing of him, from its second row on, a letter an ink; a dot leaves what is there. */
const FACE: Record<Facing, readonly string[]> = {
  front: ['..hwwwwwh..', '.hhhwhwhhh.', '.heehhheeh.', '.hHehhheHh.', '.shhhnhhhs.', '..sHnnnHs..'],
  side: ['.......hh..', '......hhhh.', '..kkkhheeh.', '.....hhhehh', '......hhhhn', '......HHHh.'],
  back: ['...........', '...........', '.kkkkkkkkk.', '...........', '...........', '...........'],
}
/* Its ears, two rows over his head and one on it. */
const EARS: Record<Facing, readonly string[]> = {
  front: ['.h.......h.', '.hh.....hh.', '.hHw...wHh.'],
  side: ['.....h.....', '....hh.....', '....hHh....'],
  back: ['.h.......h.', '.hh.....hh.', '.hhw...whh.'],
}
const OVER = 2
const WIDE = 11

/* Bent down over his knees his head is so many rows and columns further on; from behind one does not see it. */
const BENT: Record<Facing, readonly [number, number] | null> = { front: [1, 0], side: [0, 1], back: null }

interface Laid {
  face: Facing
  down: number
  on: number
  mirrored: boolean
}

/* Which side of the mask is seen, and where. A head that turns shows its side a cell further in. */
function laidOf(q: Pilot, bent: boolean): Laid | null {
  if (bent) {
    const by = BENT[q.face]
    return by === null ? null : { face: q.face, down: by[0], on: by[1], mirrored: false }
  }
  const turn = turnOf(q.nay)
  return turn === 0 ? { face: q.face, down: 0, on: 0, mirrored: false } : { face: 'side', down: 0, on: -1, mirrored: turn < 0 }
}

const inkAt = (rows: readonly string[], { on, mirrored }: Laid, j: number, i: number): string => rows[j]?.[(mirrored ? WIDE - 1 - i : i) - on] ?? '.'

/* Where his glass is cracked one of the eyes has gone out. */
const lit = (ink: string, i: number, out: boolean): string => (ink === 'e' && out && i > WIDE / 2 ? (i % 2 === 0 ? 'x' : 'n') : ink)

/* The rows of him with the mask over his glass. */
export function masked(rows: readonly string[], q: Pilot, bent: boolean): readonly string[] {
  const laid = q.suit?.wears('mask') === true ? laidOf(q, bent) : null
  if (laid === null) {
    return rows
  }
  const out = q.hurts !== null && sizeOf(q.hurts.seen, 'glass') > 0
  return rows.map((row, j) => {
    const n = j - laid.down
    if (n < 0 || n > FACE.front.length) {
      return row
    }
    return [...row].map((was, i) => {
      const ink = n === 0 ? inkAt(EARS[laid.face], laid, OVER, i) : inkAt(FACE[laid.face], laid, n - 1, i)
      return ink === '.' ? was : lit(ink, i, out)
    }).join('')
  })
}

/* The same for a film of him: his rows with the mask on and its ears above. */
export const maskedRows = (rows: readonly string[], face: Facing): string[] => [
  ...EARS[face].slice(0, OVER),
  ...rows.map((row, j) => [...row].map((was, i) => {
    const ink = (j === 0 ? EARS[face][OVER] : FACE[face][j - 1])?.[i] ?? '.'
    return ink === '.' ? was : ink
  }).join('')),
]

/* What of its ears stands over the first row of him. */
export function earInk(q: Pilot, i: number, j: number): RGB | undefined {
  const bent = q.spent || q.down > 0
  const laid = q.suit?.wears('mask') === true ? laidOf(q, bent) : null
  return laid === null ? undefined : HIDE[inkAt(EARS[laid.face], laid, j - laid.down + OVER, i)]
}
