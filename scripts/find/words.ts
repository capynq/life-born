import { STOP_WORDS } from './find.constants'

/* Text to search terms: names split at capitals and underscores, small words dropped, endings cut so that "merge", "merged" and "merging" are one term. */

const RUN = /[A-Za-z][A-Za-z0-9]*/g
const PARTS = /[A-Z]+(?=[A-Z][a-z])|[A-Z]?[a-z]+|[A-Z]+/g
const known = new Map<string, string[]>()

const undoubled = (word: string): string => (/([^aeioulsz])\1$/.test(word) ? word.slice(0, -1) : word)

export function stem(word: string): string {
  let out = word
  if (out.length > 4 && out.endsWith('ies')) out = `${out.slice(0, -3)}y`
  else if (out.length > 3 && out.endsWith('s') && !out.endsWith('ss')) out = out.slice(0, -1)
  if (out.length > 5 && out.endsWith('ing')) out = undoubled(out.slice(0, -3))
  else if (out.length > 4 && out.endsWith('ed')) out = undoubled(out.slice(0, -2))
  return out.length > 3 && out.endsWith('e') ? out.slice(0, -1) : out
}

function termsOfRun(run: string): string[] {
  let terms = known.get(run)
  if (terms) return terms
  terms = (run.match(PARTS) ?? []).map((p) => p.toLowerCase()).filter((p) => p.length > 1 && !STOP_WORDS.has(p)).map(stem)
  known.set(run, terms)
  return terms
}

export function termsOf(text: string): string[] {
  const out: string[] = []
  for (const run of text.match(RUN) ?? []) for (const term of termsOfRun(run)) out.push(term)
  return out
}
