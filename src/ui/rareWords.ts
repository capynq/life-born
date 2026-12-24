import type { StarMarks } from '../render/rare/markBook'
import { formatSignificant } from './describeFormat'
import type { CardLines } from './describeKind'
import { KM_S_PER_SPEED, RARE_STAR_WORDS as W } from './rareWords.constants'

type Worn = 'soot' | 'bow' | 'disc' | 'dust'

/* What a rare star can wear, the most telling first. */
const WORN: readonly Worn[] = ['soot', 'bow', 'disc', 'dust']

function wornOf(marks: Readonly<StarMarks> | undefined): Worn[] {
  return marks === undefined ? [] : WORN.filter((worn) => marks[worn] > 0)
}

/* The word for a star that wears something rare, from the word for its kind: it names all of it, as the finder counts it under each. */
export function rareKindWord(kind: string, marks: Readonly<StarMarks> | undefined): string {
  return wornOf(marks).reduce((word, worn) => W[worn].word(word), kind)
}

function noteOf(worn: Worn, marks: Readonly<StarMarks>, paired: boolean): string {
  switch (worn) {
    case 'soot':
      return paired ? W.soot.wound : W.soot.note
    case 'bow':
      return W.bow.note(formatSignificant(marks.speed * KM_S_PER_SPEED))
    case 'disc':
      return W.disc.note(formatSignificant(1 + marks.oblate))
    case 'dust':
      return W.dust.note
  }
}

/* What the card of a rare star says of what it wears (LB-144): a word for each, and one line for the most telling. */
export function rareStarLines(lines: CardLines, marks: Readonly<StarMarks> | undefined, paired: boolean): CardLines {
  const [worn] = wornOf(marks)
  if (marks === undefined || worn === undefined) {
    return lines
  }
  return { ...lines, kind: lines.kind === undefined ? undefined : rareKindWord(lines.kind, marks), remnant: noteOf(worn, marks, paired) }
}
