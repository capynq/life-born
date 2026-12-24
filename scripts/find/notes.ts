import { posix } from 'node:path'
import type { CodeFile } from './readCode'

/* The area notes describe files in plain words. Each sentence that names a file, by its name or by one of its exports, is searched as words of that file. */

export interface Sentence {
  refs: string[]
  /* The sentence alone, and with its heading and bullet lead before it. */
  said: string
  text: string
}

export function sentencesOf(note: string): Sentence[] {
  let heading = ''
  return note.split('\n').flatMap((line) => {
    if (line.startsWith('#')) {
      heading = line.replace(/^#+\s*/, '')
      return []
    }
    const bullet = line.replace(/^\s*[-*]\s+/, '')
    const lead = /^([^`.]{3,60}?)[:(]/.exec(bullet)?.[1] ?? ''
    return bullet.split(/(?<=[.;])\s+(?=[A-Z`(])/).map((sentence) => ({
      refs: [...sentence.matchAll(/`([^`\n]+)`/g)].map((m) => m[1]),
      said: sentence,
      text: `${heading}. ${lead}. ${sentence}`,
    }))
  })
}

function byName(files: Iterable<CodeFile>): (ref: string) => string[] {
  const names = new Map<string, string[]>()
  const exported = new Map<string, string[]>()
  const paths: string[] = []
  for (const file of files) {
    paths.push(file.path)
    const base = posix.basename(file.path)
    names.set(base, [...(names.get(base) ?? []), file.path])
    for (const name of file.names) exported.set(name, [...(exported.get(name) ?? []), file.path])
  }
  return (ref) => {
    if (ref.includes('*')) {
      const pattern = new RegExp(`(^|/)${ref.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*')}$`)
      return paths.filter((p) => pattern.test(p))
    }
    if (/\.(ts|mjs)$/.test(ref)) return (names.get(posix.basename(ref)) ?? []).filter((p) => p === ref || p.endsWith(`/${ref}`))
    const owners = exported.get(ref.replace(/(\.\w+)?(\(.*\))?$/, '')) ?? []
    return owners.length === 1 ? owners : []
  }
}

/* Adds each note sentence to the files it names. A sentence that names many files says little about each. */
export function noteWords(notes: string[], files: CodeFile[]): void {
  const resolve = byName(files)
  const byPath = new Map(files.map((f) => [f.path, f]))
  for (const note of notes) {
    for (const { refs, text } of sentencesOf(note)) {
      const named = [...new Set(refs.flatMap(resolve))]
      if (named.length === 0 || named.length > 12) continue
      const words = named.length > 3 ? text.slice(0, 160) : text
      for (const path of named) (byPath.get(path) as CodeFile).fields.notes += ` ${words}`
    }
  }
}
