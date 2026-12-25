import { CIV_EPITAPH_COLUMNS } from '../../../features/civs/frame'
import { civName } from '../../../names/civNames'
import { APART_TITLE, ASCENDED_TITLE, ascendedWhy, endWhy, joinedTitle, joinedWhy, type PeopleWords } from '../../../ui/people/peopleText'
import { endLine } from '../../../ui/civText'
import { lowerFirst } from '../../../ui/sentence'
import { formatYears } from '../../../ui/timeScale'
import type { FrameData } from '../../../worker/protocol'
import type { CivBook } from '../../civBook'

/* The breakaways a people that broke apart left, largest first: living ones that began as it ended. */
export function heirIdsOf(book: CivBook, civ: number): number[] {
  const end = book.epitaphs.get(civ)?.ended
  if (end === undefined) {
    return []
  }
  return [...book.civs.values()].filter((info) => info.parent === civ && info.born >= end - 1).sort((a, b) => b.lights - a.lights || a.id - b.id).map((info) => info.id)
}

function brokeApart(book: CivBook, civ: number, ended: number): boolean {
  return heirIdsOf(book, civ).length > 0 || [...book.epitaphs.values()].some((one) => one.parent === civ && one.born >= ended - 1)
}

/* The living people that one joined in union lives on in, through later unions too; -1 when there was none or it is gone. */
export function livesOnIn(book: CivBook, civ: number): number {
  let at = book.epitaphs.get(civ)?.joined ?? -1
  for (let steps = book.epitaphs.size; at >= 0 && !book.civs.has(at) && steps > 0; steps--) {
    at = book.epitaphs.get(at)?.joined ?? -1
  }
  return book.civs.has(at) ? at : -1
}

/* How a people ended, in two words and a line: a union, a break-up, an ascent, else its own cause; its whole life, and what of it lives now. */
export function endOf(book: CivBook, civ: number, nameOf: (civ: number) => string): PeopleWords | null {
  const epitaph = book.epitaphs.get(civ)
  if (epitaph === undefined) {
    return null
  }
  const lived = formatYears(Math.max(0, epitaph.ended - epitaph.born))
  if (epitaph.joined >= 0) {
    const host = livesOnIn(book, civ)
    return { title: joinedTitle(nameOf(epitaph.joined)), why: joinedWhy(lived, host >= 0), icon: 'union', mood: host >= 0 ? 'joined' : 'ended' }
  }
  if (epitaph.ascended) {
    return { title: ASCENDED_TITLE, why: ascendedWhy(lived), icon: 'golden', mood: 'ended' }
  }
  const apart = brokeApart(book, civ, epitaph.ended)
  return { title: apart ? APART_TITLE : endLine(epitaph.cause), why: endWhy(lived, heirIdsOf(book, civ).length), icon: apart ? 'apart' : 'ended', mood: 'ended' }
}

const JOINED_COLUMN = 10
const ASCENDED_COLUMN = 11

/* The people one joined, read from the frame's own epitaph since an event comes before the book is read; -1 for none. */
export function joinedIn(frame: Pick<FrameData, 'civEpitaphs'>, civ: number): number {
  const o = epitaphAt(frame.civEpitaphs, civ)
  return o < 0 ? -1 : frame.civEpitaphs[o + JOINED_COLUMN]
}

/* The end in the middle of a sentence, for a toast and the Story. */
export function endWords(seed: number, end: { civ: number; cause: number }, frame: Pick<FrameData, 'civEpitaphs'>): string {
  const host = joinedIn(frame, end.civ)
  if (host >= 0) {
    return lowerFirst(joinedTitle(civName(seed, host)))
  }
  const o = epitaphAt(frame.civEpitaphs, end.civ)
  return lowerFirst(o >= 0 && frame.civEpitaphs[o + ASCENDED_COLUMN] > 0 ? ASCENDED_TITLE : endLine(end.cause))
}

function epitaphAt(rows: Float64Array, civ: number): number {
  for (let o = 0; o + CIV_EPITAPH_COLUMNS <= rows.length; o += CIV_EPITAPH_COLUMNS) {
    if (rows[o] === civ) {
      return o
    }
  }
  return -1
}
