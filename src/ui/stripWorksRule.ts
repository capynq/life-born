import type { ColonyLook } from '../render/colonies/colonyRule'
import { stageOf, type StationLook } from '../render/stations/stationRule'
import { STATE, STATION } from '../render/stations/stations.constants'
import { DARK_INKS, WORK_GLYPHS, WORKS_TEXT } from './stripWorks.constants'

/* Which marks a world's picture carries in the card's row (LB-143): its station and its colony, as the scene draws them. */

export interface WorkMark {
  glyph: keyof typeof WORK_GLYPHS
  dark: boolean
  tip: string
}

export interface SlotWorks {
  station: WorkMark | null
  colony: WorkMark | null
}

/* All of a world's marks in words, for a reader and for the keyboard. */
export const worksWords = (works: SlotWorks): string[] => [works.station, works.colony].flatMap((mark) => (mark === null ? [] : [mark.tip]))

/* `people` as in "the Kelani". */
export function stationMarkOf(look: StationLook, people: string): WorkMark {
  if (look.state === STATE.broken) {
    return { glyph: 'wreck', dark: false, tip: WORKS_TEXT.broken(people) }
  }
  const stage = stageOf(look)
  const what = WORKS_TEXT.station(stage, people)
  const dark = look.state === STATE.dark
  return { glyph: stage < STATION.wheel ? 'wings' : 'wheel', dark, tip: dark ? WORKS_TEXT.dark(what) : what }
}

/* `people` is empty when nobody is known to live there. */
export function colonyMarkOf(look: Pick<ColonyLook, 'ruined' | 'lit'>, people: string): WorkMark {
  if (look.ruined) {
    return { glyph: 'ruin', dark: false, tip: WORKS_TEXT.ruin }
  }
  const dark = look.lit <= 0
  const what = WORKS_TEXT.colony(people)
  return { glyph: 'colony', dark, tip: dark ? WORKS_TEXT.dark(what) : what }
}

/* The mark's picture: its lights out in a dark age, and a dark rim round it, so that it reads over a bright world. */
export function workRows({ glyph, dark }: Pick<WorkMark, 'glyph' | 'dark'>): string[] {
  const rows: readonly string[] = WORK_GLYPHS[glyph]
  const ink = (x: number, y: number): string => rows[y]?.[x] ?? '.'
  const beside = (x: number, y: number): boolean => [-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => ink(x + dx, y + dy) !== '.'))
  return Array.from({ length: rows.length + 2 }, (_, j) =>
    Array.from({ length: rows[0].length + 2 }, (_, i) => {
      const own = ink(i - 1, j - 1)
      return own !== '.' ? (dark ? (DARK_INKS[own] ?? own) : own) : beside(i - 1, j - 1) ? 'k' : '.'
    }).join(''),
  )
}
