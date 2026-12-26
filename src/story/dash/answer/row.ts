import type { Screen } from '../../base/screen'
import { SUNLIT } from '../card/card.constants'
import { paintKey, roomOf } from '../../hints/keycap'
import type { Key } from '../../hints/hints.constants'
import { ANSWER, PICTURES, type Picture } from './answer.constants'
import type { Guide, Seen } from './guide'
import { picture } from './paintAnswer'

/* One of the small things that stand side by side at the foot of the picture. */
export type Small = { is: 'picture'; of: Picture } | { is: 'key'; key: Key } | ({ is: 'world' } & Seen)

/* The pictures of an answer, with the key before the look it asks for, and after a source the world here that has it. */
export function rowOf(pictures: readonly Picture[], guide: Guide): Small[] {
  const from = pictures.indexOf('from')
  return pictures.flatMap((of, n): Small[] => {
    const seen = from >= 0 && n > from ? guide.where(of) : null
    const key = of === 'scan' ? guide.key() : null
    return [...(key === null ? [] : [{ is: 'key', key } as const]), { is: 'picture', of }, ...(seen === null ? [] : [{ is: 'world', ...seen } as const])]
  })
}

export const nameOf = (k: Small): string => (k.is === 'picture' ? k.of : k.is === 'key' ? k.key : `${k.c.join('.')}${k.bands ? 'b' : ''}`)

const across = (k: Small): number => (k.is === 'picture' ? PICTURES[k.of].rows[0].length : k.is === 'key' ? roomOf(k.key, 'small').w : ANSWER.world * 2 + 1)

export const wideOf = (row: readonly Small[]): number => row.reduce((n, k) => n + across(k) + ANSWER.gap, -ANSWER.gap)

/* A world a few cells wide, lit from its upper left. */
function globe(p: Screen, { c, bands }: Seen, x: number, y: number, a: number): void {
  const r = ANSWER.world
  for (let j = -r; j <= r; j++) {
    for (let i = -r; i <= r; i++) {
      if (i * i + j * j <= r * r + 1) {
        const k = SUNLIT[i + j < -1 ? 0 : i + j < 3 ? 1 : 2] * (bands && Math.abs(j) % 3 === 1 ? 0.7 : 1)
        p.ink(x + i, y + j, [c[0] * k, c[1] * k, c[2] * k], a)
      }
    }
  }
}

/* From `x` on, their middles at `y`. */
export function paintRow(p: Screen, row: readonly Small[], x: number, y: number, a: number): void {
  let at = x
  for (const k of row) {
    if (k.is === 'picture') {
      picture(p, k.of, at, y - Math.floor(PICTURES[k.of].rows.length / 2), a)
    } else if (k.is === 'key') {
      paintKey(p, k.key, 'small', { x: at, y: y - Math.floor(roomOf(k.key, 'small').h / 2), a, down: true })
    } else {
      globe(p, k, at + ANSWER.world, y, a)
    }
    at += across(k) + ANSWER.gap
  }
}
