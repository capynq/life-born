import type { Input } from '../../flight/input'
import type { Needs } from '../../flight/needs'
import type { Body } from '../../hints/near/clear'
import type { Known } from '../known'
import { REACH, WORDS } from '../map.constants'
import { underPointer, type Onto } from '../stars/pointed'
import type { Light } from '../stars/reach'
import type { Spot } from '../stars/room'
import type { Answers, Lies } from './answers'
import { crackAt, type Told, type Word } from './told'

/* What of the map is asked about. */
interface Seen {
  readonly open: boolean
  readonly w: number
  readonly h: number
  readonly foot: boolean
  readonly jumps: boolean
  readonly needs: Pick<Needs, 'hurt'>
  at(light: Light): Spot
}

/* What of the stars is told large or in a word now, for a hint to keep clear of. */
export const bodiesOf = (map: Lies, reads: Answers, told: Told): Body[] => [reads.body(map), told.body(map.w)].filter((k) => k !== null)

/* Her own star, or why she cannot go to one: what she lacks for any leap stands beside her and needs no word; else it is too far, she could if he were in her, or near as it is it has no worlds. One she can go to answers by itself. */
function wordOf(map: Seen, light: Light, home: boolean): string | null {
  if (home || light.open) {
    return home ? WORDS.home : null
  }
  if (!map.jumps) {
    return ''
  }
  if (light.units > REACH.units) {
    return WORDS.far
  }
  return map.foot ? WORDS.ship : WORDS.bare
}

/* What the pointer is on, and what was just asked for, by a click or, `keyed`, by the key for a leap that cannot be, or `dim`, by her light that does not reach it; the click is used up. The first of all lights is her own. */
export function asked(map: Seen, input: Pick<Input, 'mx' | 'my' | 'seen' | 'click'>, all: readonly Light[], known: Known, keyed: Light | null = null, dim: Light | null = null): [over: Word | null, clicked: Word | null] {
  const clicked = input.click()
  if (!map.open) {
    return [null, null]
  }
  const said = (light: Light): Word | null => {
    const word = wordOf(map, light, light === all[0])
    const at = map.at(light)
    return word === null ? null : { word, at, star: true, far: word === '' || word === WORDS.far, under: known.over(at) }
  }
  if (dim !== null) {
    const at = map.at(dim)
    return [null, { word: WORDS.far, at, star: true, under: known.over(at) }]
  }
  if (keyed !== null) {
    return [null, said(keyed)]
  }
  if (!input.seen) {
    return [null, null]
  }
  const { mx, my } = input
  const sign = known.signAt(mx, my)
  const over = sign === null ? crackAt(map, mx, my) : { word: WORDS[sign.what], at: sign, star: false }
  if (!clicked) {
    return [over, null]
  }
  const onto: Onto = { x: (k) => map.at(k).x, y: (k) => map.at(k).y }
  const light = underPointer(all, onto, mx, my)
  return [over, light === null ? null : said(light)]
}
