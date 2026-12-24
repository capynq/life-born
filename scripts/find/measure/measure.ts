import { resultsOf } from '../answer'
import type { Index } from '../buildIndex'
import { filesNamed } from '../links'
import { HELD_OUT, TOP, TUNED_ON, type Question } from './questions.constants'

/* How often the file that answers a question is among the first. Run by hand: it moves with every edit of the tree. */

function half(index: Index, asked: Question[]): { line: string; missed: Question[] } {
  const places = asked.map(([question, exported]) => {
    const wanted = filesNamed(index, exported)
    return wanted.length === 1 ? resultsOf(index, question).indexOf(wanted[0]) : -1
  })
  const missed = asked.filter((_, i) => places[i] < 0 || places[i] >= TOP)
  return { line: `${asked.length - missed.length} of ${asked.length} in the first ${TOP}, ${places.filter((p) => p === 0).length} first`, missed }
}

export function measureLines(index: Index): string[] {
  const tuned = half(index, TUNED_ON)
  const held = half(index, HELD_OUT)
  const unknown = [...TUNED_ON, ...HELD_OUT].filter(([, exported]) => filesNamed(index, exported).length !== 1)
  return [
    `tuned on: ${tuned.line}`,
    `held out: ${held.line}`,
    ...tuned.missed.map(([question, exported]) => `  missed ${exported}: ${question}`),
    ...unknown.map(([, exported]) => `  not one file's export any more: ${exported}`),
  ]
}
