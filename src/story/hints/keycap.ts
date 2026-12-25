import type { RGB } from '../base/math'
import type { Screen } from '../base/screen'
import { INK, LARGE, SHIFT_MARK, SMALL, SPACE_MARK, type Key } from './hints.constants'

export interface Drawn {
  x: number
  y: number
  /* How strongly it stands there, 0 to 1. */
  a: number
  /* Pressed down, and lit. */
  down: boolean
}

type Size = 'small' | 'large'
const KEY = { small: { w: 9, h: 9 }, large: { w: 13, h: 13 } } as const
const WIDE: Record<Size, Partial<Record<Key, number>>> = { small: { shift: 13, space: 17 }, large: { shift: 17, space: 27 } }
export const MOUSE = { w: 11, h: 15 } as const
const GAP = 1

export function rowsAt(p: Screen, rows: readonly string[], x: number, y: number, c: RGB, a: number): void {
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      if (row[i] === '#') {
        p.ink(x + i, y + j, c, a)
      }
    }
  })
}

const markOf = (key: Key, size: Size): readonly string[] => (key === 'shift' ? SHIFT_MARK : key === 'space' ? SPACE_MARK : (size === 'small' ? SMALL : LARGE)[key])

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

type Button = 'left' | 'right' | 'wheel'
const BUTTONS: ReadonlySet<Key> = new Set<Button>(['left', 'right', 'wheel'])
const isButton = (key: Key): key is Button => BUTTONS.has(key)

/* The wheel between the buttons; it rolls a row on when it is turned. */
function wheel(p: Screen, { x, y, a, down }: Drawn): void {
  const mid = (MOUSE.w - 1) / 2
  for (let j = 2; j < 9; j++) {
    for (let i = mid - 1; i <= mid + 1; i++) {
      p.ink(x + i, y + j, (j + (down ? 1 : 0)) % 3 === 0 ? INK.side : INK.lit, a)
    }
  }
}

/* The mouse from above, one of its buttons lit. */
function mouse(p: Screen, button: Button, { x, y, a, down }: Drawn): void {
  const { w, h } = MOUSE
  const mid = (w - 1) / 2
  for (let j = 0; j < h; j++) {
    const cut = j === 0 || j === h - 1 ? 3 : j === 1 || j === h - 2 ? 1 : 0
    for (let i = cut; i < w - cut; i++) {
      const rim = i === cut || i === w - 1 - cut || j === 0 || j === h - 1 || (cut === 1 && (i < 3 || i > w - 4))
      const split = j === 6 || (i === mid && j < 6)
      const mine = j < 6 && (button === 'right' ? i > mid : button === 'left' && i < mid)
      p.ink(x + i, y + j, rim || split ? INK.edge : mine ? (down ? INK.lit : [150, 124, 66]) : INK.face, a)
    }
  }
}

/* How much room a key takes. */
export function roomOf(key: Key, size: Size): { w: number; h: number } {
  const { w, h } = KEY[size]
  if (isButton(key)) {
    return MOUSE
  }
  if (key === 'wasd') {
    return { w: w * 3 + GAP * 2, h: h * 2 + 4 }
  }
  return { w: key === 'ad' ? w * 2 + GAP : (WIDE[size][key] ?? w), h: h + 2 }
}

export function paintKey(p: Screen, key: Key, size: Size, at: Drawn): void {
  const { w, h } = KEY[size]
  if (isButton(key)) {
    mouse(p, key, at)
    if (key === 'wheel') {
      wheel(p, at)
    }
  } else if (key === 'ad') {
    cap(p, 'a', size, at)
    cap(p, 'd', size, { ...at, x: at.x + w + GAP })
  } else if (key === 'wasd') {
    cap(p, 'w', size, { ...at, x: at.x + w + GAP })
    ;(['a', 's', 'd'] as const).forEach((k, n) => cap(p, k, size, { ...at, x: at.x + n * (w + GAP), y: at.y + h + 2 }))
  } else {
    cap(p, key, size, at)
  }
}
