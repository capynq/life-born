import { posix } from 'node:path'
import type { Entry, Index } from './buildIndex'

/* Who imports whom, from the index. */

const reversed = new WeakMap<Index, Map<Entry, Entry[]>>()

export interface Link {
  entry: Entry
  typeOnly: boolean
}

export function importsOf(index: Index, entry: Entry): Link[] {
  return entry.imports.map((i) => ({ entry: index.entries[i < 0 ? -i - 1 : i], typeOnly: i < 0 }))
}

export function importersOf(index: Index, entry: Entry): Entry[] {
  let importers = reversed.get(index)
  if (!importers) {
    importers = new Map()
    for (const from of index.entries) {
      for (const { entry: to } of importsOf(index, from)) {
        const list = importers.get(to)
        if (list) list.push(from)
        else importers.set(to, [from])
      }
    }
    reversed.set(index, importers)
  }
  return importers.get(entry) ?? []
}

/* A path as the index writes it, whether it was asked from the root of the disk, with ./ or with a closing slash. */
export const inTree = (root: string, asked: string): string => posix.relative(root, posix.resolve(root, asked))

/* A file that hands on another's export is not where it lives. */
const declaring = (index: Index, found: Entry[]): Entry[] => found.filter((e) => !importsOf(index, e).some((l) => l.entry !== e && found.includes(l.entry)))

/* The code files a name may mean: a path, the end of a path with or without its ending, or an export. */
export function filesNamed(index: Index, name: string): Entry[] {
  const code = index.entries.filter((e) => e.line === 0 && !e.path.endsWith('.md'))
  const wanted = posix.normalize(name)
  const exact = code.filter((e) => e.path === wanted)
  if (exact.length > 0) return exact
  const ending = code.filter((e) => e.path.endsWith(`/${wanted}`) || e.path.replace(/\.(ts|mjs)$/, '').endsWith(`/${wanted}`))
  return ending.length > 0 ? ending : declaring(index, code.filter((e) => e.names.includes(name)))
}

export function whoLines(root: string, index: Index, name: string): string[] {
  const found = filesNamed(index, posix.isAbsolute(name) ? inTree(root, name) : name)
  if (found.length === 0) return [`no code file or export is named ${name}`]
  if (found.length > 1) return [`${name} may be any of these; name one:`, ...found.map((e) => `  ${e.path}`)]
  const [entry] = found
  const importers = importersOf(index, entry).map((e) => `  ${e.path}`).sort()
  const imports = importsOf(index, entry).map((l) => `  ${l.entry.path}${l.typeOnly ? ' (type)' : ''}`).sort()
  return [entry.path, `imported by ${importers.length}:`, ...importers, `imports ${imports.length}:`, ...imports]
}
