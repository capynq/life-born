import type { RGB } from '../base/math'
import type { Screen } from '../base/screen'
import { INK, LARGE, MARKS, SMALL, TOGETHER, type Key } from './hints.constants'

export interface Drawn {
  x: number
  y: number
  /* How strongly it stands there, 0 to 1. */
  a: number
  /* Pressed down, and lit. */
  down: boolean
  /* Of several keys only this one goes down. */
  only?: Key
  /* So many rows a wheel has rolled toward the hand. */
  roll?: number
}

export type Size = 'small' | 'large' | 'film'
const KEY = { small: { w: 9, h: 9 }, large: { w: 13, h: 13 }, film: { w: 17, h: 16 } } as const
const WIDE: Record<Size, Partial<Record<Key, number>>> = { small: { shift: 13, space: 17, choose: 17, esc: 17 }, large: { shift: 17, space: 27, choose: 21, esc: 21 }, film: { shift: 21, space: 29 } }
/* The mouse: how wide and high, how far down its buttons go, and how many cells its rounded rows lack at each side. */
const SMALL_MOUSE = { w: 11, h: 15, split: 6, cuts: [3, 1] } as const
const FILM_MOUSE = { w: 17, h: 24, split: 10, cuts: [5, 3, 2, 1, 1] } as const
const mouseOf = (size: Size): typeof SMALL_MOUSE | typeof FILM_MOUSE => (size === 'film' ? FILM_MOUSE : SMALL_MOUSE)
const GAP = 1
/* The button it is about, not pressed. */
const DULL: RGB = [150, 124, 66]

export function rowsAt(p: Screen, rows: readonly string[], x: number, y: number, c: RGB, a: number): void {
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      if (row[i] === '#') {
        p.ink(x + i, y + j, c, a)
      }
    }
  })
}

const markOf = (key: Key, size: Size): readonly string[] => MARKS[key] ?? (size === 'small' ? SMALL : LARGE)[key]

/* One key seen a little from the front: pressed, it goes down and lights up. */
function cap(p: Screen, key: Key, size: Size, { x, y, a, down }: Drawn): void {
  const { h } = KEY[size]
  const w = WIDE[size][key] ?? KEY[size].w
  const sink = down ? 1 : 0
  const edge = down ? INK.lit : INK.edge
  for (let j = 0; j <= h + 1; j++) {
    for (let i = 0; i < w; i++) {
      const corner = (i === 0 || i === w - 1) && (j === sink || j === h + 1)
      if (j < sink || corner) {
        continue
      }
      const rim = i === 0 || i === w - 1 || j === sink || j === h - 1 + sink
      p.ink(x + i, y + j, j >= h + sink ? INK.side : rim ? edge : INK.face, a)
    }
  }
  const mark = markOf(key, size)
  rowsAt(p, mark, x + Math.floor((w - mark[0].length) / 2), y + sink + Math.floor((h - mark.length) / 2), down ? INK.lit : INK.letter, a)
}

type Button = 'left' | 'right' | 'wheel' | 'aim'
const BUTTONS: ReadonlySet<Key> = new Set<Button>(['left', 'right', 'wheel', 'aim'])
const isButton = (key: Key): key is Button => BUTTONS.has(key)

/* The wheel between the buttons; it rolls a row on when it is turned. */
function wheel(p: Screen, size: Size, { x, y, a, down, roll = down ? -1 : 0 }: Drawn): void {
  const { w, split } = mouseOf(size)
  const mid = (w - 1) / 2
  for (let j = 2; j < split + 3; j++) {
    for (let i = mid - 1; i <= mid + 1; i++) {
      p.ink(x + i, y + j, (((j - roll) % 3) + 3) % 3 === 0 ? INK.side : down || size !== 'film' ? INK.lit : DULL, a)
    }
  }
}

/* The mouse from above, one of its buttons lit, or none where it is only moved. */
function mouse(p: Screen, button: Button, size: Size, { x, y, a, down }: Drawn): void {
  const { w, h, split, cuts } = mouseOf(size)
  const mid = (w - 1) / 2
  const cutOf = (j: number): number => (j < 0 || j >= h ? w : (cuts[Math.min(j, h - 1 - j)] ?? 0))
  for (let j = 0; j < h; j++) {
    const cut = cutOf(j)
    for (let i = cut; i < w - cut; i++) {
      const aside = Math.min(i, w - 1 - i)
      const rim = aside === cut || aside < cutOf(j - 1) || aside < cutOf(j + 1)
      const parts = j === split || (i === mid && j < split)
      const mine = j < split && (button === 'right' ? i > mid : button === 'left' && i < mid)
      p.ink(x + i, y + j, rim || parts ? INK.edge : mine ? (down ? INK.lit : DULL) : INK.face, a)
    }
  }
}

/* How much room a key takes. */
export function roomOf(key: Key, size: Size): { w: number; h: number } {
  const { w, h } = KEY[size]
  if (isButton(key)) {
    return mouseOf(size)
  }
  if (key === 'wasd') {
    return { w: w * 3 + GAP * 2, h: h * 2 + 4 }
  }
  return { w: TOGETHER[key] === undefined ? (WIDE[size][key] ?? w) : w * 2 + GAP, h: h + 2 }
}

export function paintKey(p: Screen, key: Key, size: Size, at: Drawn): void {
  const { w, h } = KEY[size]
  const one = (k: Key, x: number, y: number): void => cap(p, k, size, { ...at, x, y, down: at.down && (at.only ?? k) === k })
  if (isButton(key)) {
    mouse(p, key, size, at)
    if (key === 'wheel') {
      wheel(p, size, at)
    }
  } else if (key === 'wasd') {
    one('w', at.x + w + GAP, at.y)
    ;(['a', 's', 'd'] as const).forEach((k, n) => one(k, at.x + n * (w + GAP), at.y + h + 2))
  } else {
    (TOGETHER[key] ?? [key]).forEach((k, n) => one(k, at.x + n * (w + GAP), at.y))
  }
}
