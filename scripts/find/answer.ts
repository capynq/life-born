import { readFileSync } from 'node:fs'
import { join, posix } from 'node:path'
import type { Entry, Index } from './buildIndex'
import { DOC_LINES_AT_MOST, RESULT_LINES, TESTS_NAMED, WHAT_CHARS } from './find.constants'
import { importersOf } from './links'
import { ideasOf, rank, weightOf, type Idea } from './rank'
import { termsOf } from './words'

/* The answer to a question: a few lines, each a place and what it is, then the tests of the best file. */

export const isDoc = (entry: Entry): boolean => entry.path.endsWith('.md')

export const clip = (text: string, chars: number = WHAT_CHARS): string => (text.length <= chars ? text : `${text.slice(0, chars - 1).trimEnd()}…`)

/* The first entries by score, with only a few note sections among them. */
export function resultsOf(index: Index, question: string): Entry[] {
  const out: Entry[] = []
  let docs = 0
  for (const { entry } of rank(index, question)) {
    if (isDoc(entry) && ++docs > DOC_LINES_AT_MOST) continue
    out.push(entry)
    if (out.length === RESULT_LINES) break
  }
  return out
}

/* The declaration or comment line of a file that meets the most of the question. */
function lineOf(index: Index, text: string, ideas: Idea[]): number {
  let best = 0
  let line = 1
  text.split('\n').forEach((row, i) => {
    const declares = /^export |^(async )?(function|class|const|interface|type) |^\s*\/\*/.test(row)
    if (!declares && best > 0) return
    const words = new Set(termsOf(row))
    const met = ideas.reduce((sum, idea) => sum + Math.max(0, ...[...idea].map(([term, share]) => (words.has(term) ? share * weightOf(index, term) : 0))), 0)
    const score = declares ? met + (row.startsWith('export ') ? 0.5 : 0) : met / 4
    if (score > best) {
      best = score
      line = i + 1
    }
  })
  return line
}

/* Tests that import the file, closest by name first; if none, the tests of the files that import it. */
export function testsFor(index: Index, entry: Entry): string {
  const isTest = (e: Entry): boolean => e.path.endsWith('.test.ts')
  const near = (from: Entry): Entry[] => importersOf(index, from).flatMap((e) => (isTest(e) ? [e] : e.path.startsWith('tests/') ? importersOf(index, e).filter(isTest) : []))
  let tests = near(entry)
  let how = 'tests'
  if (tests.length === 0) {
    tests = importersOf(index, entry).flatMap(near)
    how = 'tests of its importers'
  }
  const stem = posix.basename(entry.path, '.ts').toLowerCase()
  const alike = (e: Entry): number => (posix.basename(e.path).replace(/-/g, '').toLowerCase().includes(stem) ? 0 : 1)
  const sorted = [...new Set(tests)].sort((a, b) => alike(a) - alike(b) || a.imports.length - b.imports.length || (a.path < b.path ? -1 : 1))
  if (sorted.length === 0) return `tests: none import ${entry.path}`
  const more = sorted.length > TESTS_NAMED ? ` (+${sorted.length - TESTS_NAMED} more)` : ''
  return `${how} of ${posix.basename(entry.path)}: ${sorted.slice(0, TESTS_NAMED).map((e) => e.path).join(' ')}${more}`
}

export function answer(root: string, index: Index, question: string): string[] {
  const ideas = ideasOf(question)
  const results = resultsOf(index, question)
  if (results.length === 0) return ['nothing matched; say it in other words']
  const lines = results.map((entry) => {
    const line = entry.line || lineOf(index, readFileSync(join(root, entry.path), 'utf8'), ideas)
    return `${entry.path}:${line}  ${clip(entry.what)}`
  })
  const best = results.find((e) => !isDoc(e) && !e.path.startsWith('tests/'))
  return best ? [...lines, testsFor(index, best)] : lines
}
