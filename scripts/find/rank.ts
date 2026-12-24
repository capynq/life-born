import { posix } from 'node:path'
import type { Entry, Index } from './buildIndex'
import { FACE_BONUS, KIND_WEIGHT, RANKING, SYNONYMS } from './find.constants'
import { importersOf } from './links'
import { stem, termsOf } from './words'

/* Scores every entry against a plain question. An idea is a word of the question with its synonyms; an entry gets the best of them, never their sum. */

export interface Hit {
  entry: Entry
  score: number
}

export type Idea = Map<string, number>

export function ideasOf(question: string): Idea[] {
  const groups = SYNONYMS.map((row) => row.map((w) => stem(w)))
  const seen = new Set<string>()
  return termsOf(question).flatMap((term) => {
    if (seen.has(term)) return []
    const idea: Idea = new Map()
    for (const group of groups) if (group.includes(term)) for (const other of group) idea.set(other, RANKING.synonym)
    idea.set(term, 1)
    for (const word of idea.keys()) seen.add(word)
    return [idea]
  })
}

export function weightOf(index: Index, term: string): number {
  const held = (index.postings[term]?.length ?? 0) / 2
  return held === 0 ? 0 : Math.log(1 + (index.entries.length - held + 0.5) / (held + 0.5))
}

/* The face of a folder stands for it: its index, or the file named like it. */
export function isFace(path: string): boolean {
  const base = posix.basename(path).replace(/\.(ts|mjs)$/, '').toLowerCase()
  return base === 'index' || base === posix.basename(posix.dirname(path)).toLowerCase()
}

function bestPerEntry(index: Index, idea: Idea): Map<number, number> {
  const best = new Map<number, number>()
  for (const [term, share] of idea) {
    const list = index.postings[term] ?? []
    const rarity = weightOf(index, term) * share
    for (let i = 0; i < list.length; i += 2) {
      const score = (rarity * list[i + 1]) / (RANKING.k1 + list[i + 1])
      if (score > (best.get(list[i]) ?? 0)) best.set(list[i], score)
    }
  }
  return best
}

/* What an entry is worth before any question. */
function standingOf(index: Index, entry: Entry): number {
  const code = entry.line === 0 && !entry.path.endsWith('.md')
  if (!code) return KIND_WEIGHT[entry.kind]
  const used = importersOf(index, entry).filter((e) => e.kind !== 'test').length
  const words = /(\.constants|Text)\.ts$/.test(entry.path) ? RANKING.wordsFile : 1
  return KIND_WEIGHT[entry.kind] * (isFace(entry.path) ? FACE_BONUS : 1) * words * (1 + RANKING.used * Math.log(1 + used))
}

export function rank(index: Index, question: string): Hit[] {
  const ideas = ideasOf(question)
  const sums = new Map<number, { score: number; met: number }>()
  for (const idea of ideas) {
    for (const [at, score] of bestPerEntry(index, idea)) {
      const sum = sums.get(at)
      if (sum) {
        sum.score += score
        sum.met += 1
      } else sums.set(at, { score, met: 1 })
    }
  }
  return [...sums]
    .map(([at, { score, met }]) => {
      const entry = index.entries[at]
      return { entry, score: score * standingOf(index, entry) * (1 + (RANKING.coverage * met) / ideas.length) }
    })
    .sort((a, b) => b.score - a.score || (a.entry.path < b.entry.path ? -1 : 1))
}
