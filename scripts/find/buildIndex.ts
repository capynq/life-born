import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join, posix } from 'node:path'
import { FIELD_NAMES, FIELDS, INDEX_FILE, type Field, type Kind } from './find.constants'
import { noteWords } from './notes'
import { cleanComment, readCode, type CodeFile } from './readCode'
import { isNote, sectionsOf, type Section } from './readDocs'
import { listSources, signatureOf, type Source } from './sources'
import { termsOf } from './words'

/* The index: one entry per code file and per note section, and for each term the entries that hold it with their weighed count. Rebuilt by itself when the tree has changed. */

export interface Entry {
  path: string
  kind: Kind
  /* The heading's line for a note section, 0 for a code file, whose line is chosen per question. */
  line: number
  what: string
  names: string[]
  /* Indices of the code entries it imports; a type-only import is stored as -index - 1. */
  imports: number[]
}

export interface Index {
  signature: string
  entries: Entry[]
  /* term -> [entry, weighed count, entry, weighed count, ...] */
  postings: Record<string, number[]>
}

type Terms = Record<Field, string[]>

const emptyFields = (): Record<Field, string> => Object.fromEntries(FIELD_NAMES.map((f) => [f, ''])) as Record<Field, string>

function sectionTerms(section: Section): Terms {
  const fields = emptyFields()
  fields.name = posix.basename(section.path, '.md')
  fields.header = section.title
  fields.comments = cleanComment(section.body)
  return termsOfFields(fields)
}

const termsOfFields = (fields: Record<Field, string>): Terms => Object.fromEntries(FIELD_NAMES.map((f) => [f, termsOf(fields[f])])) as Terms

/* BM25F: each place's count is weighed and discounted by that place's length before the places are added. */
function postingsOf(docs: Terms[]): Record<string, number[]> {
  const mean = Object.fromEntries(FIELD_NAMES.map((f) => [f, docs.reduce((a, d) => a + d[f].length, 0) / Math.max(1, docs.filter((d) => d[f].length > 0).length)]))
  const postings: Record<string, number[]> = Object.create(null)
  docs.forEach((doc, at) => {
    const sums = new Map<string, number>()
    for (const field of FIELD_NAMES) {
      const { weight, lengthShare } = FIELDS[field]
      const one = weight / (1 - lengthShare + (lengthShare * doc[field].length) / (mean[field] || 1))
      for (const term of doc[field]) sums.set(term, (sums.get(term) ?? 0) + one)
    }
    for (const [term, sum] of sums) (postings[term] ??= []).push(at, Math.round(sum * 100) / 100)
  })
  return postings
}

export function buildIndex(root: string, sources: Source[] = listSources(root)): Index {
  const read = (path: string): string => readFileSync(join(root, path), 'utf8')
  const codePaths = sources.filter((s) => !s.path.endsWith('.md')).map((s) => s.path)
  const known = new Set(codePaths)
  const files: CodeFile[] = codePaths.map((path) => readCode(path, read(path), known))
  const docs = sources.filter((s) => s.path.endsWith('.md')).map((s) => ({ path: s.path, text: read(s.path) }))
  noteWords(docs.filter((d) => isNote(d.path)).map((d) => d.text), files)
  const sections = docs.flatMap((d) => sectionsOf(d.path, d.text))
  const at = new Map(files.map((f, i) => [f.path, i]))
  const entries: Entry[] = [
    ...files.map((f) => ({ path: f.path, kind: f.kind, line: 0, what: f.what, names: f.names, imports: f.imports.map((i) => (i.typeOnly ? -(at.get(i.to) as number) - 1 : (at.get(i.to) as number))) })),
    ...sections.map((s) => ({ path: s.path, kind: s.kind, line: s.line, what: s.title, names: [], imports: [] })),
  ]
  const postings = postingsOf([...files.map((f) => termsOfFields(f.fields)), ...sections.map(sectionTerms)])
  return { signature: signatureOf(sources), entries, postings }
}

function stored(file: string): Index | null {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as Index
  } catch {
    return null
  }
}

/* The stored index when it still matches the tree, else a new one. Written beside and renamed, so two searches at once never read half a file. */
export function loadIndex(root: string): Index {
  const file = join(root, INDEX_FILE)
  const sources = listSources(root)
  const old = stored(file)
  if (old?.signature === signatureOf(sources)) return old
  const index = buildIndex(root, sources)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(`${file}.${process.pid}`, JSON.stringify(index))
  renameSync(`${file}.${process.pid}`, file)
  return index
}
