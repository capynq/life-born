import type { Screen } from '../../base/screen'
import type { Place } from '../cue'
import { does } from '../echo/echo'
import { INK, LINES, SIGNS, TOGETHER, type Key, type Sign } from '../hints.constants'
import { paintKey, roomOf, rowsAt } from '../keycap'
import { smallWord } from '../paintHints'
import { ALL, ALWAYS, PAGE, WORDS, type Row } from './all.constants'

/* `byMouse`: the mouse is on. */
interface Look {
  place: Place
  tool: Sign
  /* The key that does nothing here just now. */
  idle: Key | null
  byMouse: boolean
  a: number
}

const WIDE = PAGE.column * ALL.length + PAGE.rim * 2
const HIGH = PAGE.row * ALL[0].length + PAGE.rim * 2

/* The rows of the picture it takes. */
export const rowsOfPage = (): [number, number] => [PAGE.top - PAGE.rim, PAGE.top - PAGE.rim + HIGH]

function paintRow(p: Screen, { key, word, sign, mouse }: Row, x: number, y: number, { place, tool, idle, byMouse, a }: Look): void {
  const told = LINES[place].find((k) => k.key === key || (key === 'wasd' && k.key === 'ad'))?.word || word
  const here = key !== idle && (ALWAYS.has(key) || (key === 'choose' ? does(place, 'f') : key === 'zoom' ? does(place, 'minus') : does(place, key === 'wasd' ? 'a' : key)))
  const much = a * (here ? PAGE.on : PAGE.off)
  const mark = SIGNS[key === 'f' ? tool : (WORDS[told] ?? sign ?? tool)]
  const size = TOGETHER[key] === undefined ? 'large' : 'small'
  const too = byMouse ? mouse : undefined
  const { w, h } = roomOf(key, size)
  const more = too === undefined ? { w: 0, h: 0 } : roomOf(too, size)
  const from = x + Math.round((PAGE.sign - 8 - w - more.w) / 2)
  paintKey(p, key, size, { x: from, y: y + Math.round((PAGE.row - h) / 2), a: much, down: false })
  if (too !== undefined) {
    paintKey(p, too, size, { x: from + w + 1, y: y + Math.round((PAGE.row - more.h) / 2), a: much, down: false })
  }
  if (sign !== undefined || key === 'f') {
    rowsAt(p, mark.rows, x + PAGE.sign + Math.round((13 - mark.rows[0].length) / 2), y + Math.round((PAGE.row - mark.rows.length) / 2), mark.c, much)
  }
  smallWord(p, told, x + PAGE.word, y + Math.round(PAGE.row / 2) - 2, much)
}

/* Every key there is, drawn, with what it does here; those that do nothing here are dim. */
export function paintPage(p: Screen, look: Look): void {
  const { a } = look
  const x0 = Math.round((p.w - WIDE) / 2)
  const [y0, y1] = rowsOfPage()
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x0 + WIDE; x++) {
      const rim = x === x0 || x === x0 + WIDE - 1 || y === y0 || y === y1 - 1
      const corner = (x === x0 || x === x0 + WIDE - 1) && (y === y0 || y === y1 - 1)
      if (!corner) {
        p.ink(x, y, rim ? INK.edge : INK.dark, a * (rim ? PAGE.line : PAGE.back))
      }
    }
  }
  ALL.forEach((column, n) => column.forEach((row, k) => paintRow(p, row, x0 + PAGE.rim + n * PAGE.column, PAGE.top + k * PAGE.row, look)))
}
