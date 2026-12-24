import { existsSync, readFileSync } from 'node:fs'
import { join, posix } from 'node:path'
import { clip } from './answer'
import type { Entry, Index } from './buildIndex'
import { inTree } from './links'
import { sentencesOf } from './notes'

/* The folders with one line of purpose each, as written in the area notes or a README. Where nothing is written the line says nothing: one file's comment is not its folder's purpose. */

interface Tree {
  /* folder -> the code files directly in it */
  files: Map<string, Entry[]>
  notes: Map<string, string>
}

function treeOf(root: string, index: Index): Tree {
  const files = new Map<string, Entry[]>()
  const notes = new Map<string, string>()
  for (const entry of index.entries) {
    if (entry.path.endsWith('CLAUDE.md')) notes.set(posix.dirname(entry.path), readFileSync(join(root, entry.path), 'utf8'))
    if (entry.path.endsWith('.md')) continue
    const folder = posix.dirname(entry.path)
    for (let up = posix.dirname(folder); up !== '.'; up = posix.dirname(up)) if (!files.has(up)) files.set(up, [])
    const list = files.get(folder)
    if (list) list.push(entry)
    else files.set(folder, [entry])
  }
  return { files, notes }
}

/* The first line of a note or README, when it is prose: a list item or a table speaks of one part. */
function opening(text: string | undefined): string | undefined {
  const line = text?.split('\n').find((l) => l.trim() !== '' && !/^(#|---)/.test(l))
  return line !== undefined && !/^\s*([-*|>`]|\d+\.)/.test(line) ? line : undefined
}

const readme = (root: string, folder: string): string | undefined => (existsSync(join(root, folder, 'README.md')) ? readFileSync(join(root, folder, 'README.md'), 'utf8') : undefined)

/* The root note's folder map: "`src/a`, `src/b`: what they hold." */
function rootNote(tree: Tree, folder: string): string | undefined {
  const bullets = tree.notes.get('.')?.split('\n').filter((line) => line.startsWith('- `')) ?? []
  for (const clause of bullets.flatMap((line) => line.slice(2).split(/\.\s+(?=`)/))) {
    const colon = clause.indexOf(': ')
    if (colon > 0 && [`\`${folder}\``, `\`${folder}/\``].some((name) => clause.slice(0, colon).includes(name))) return clause.slice(colon + 2)
  }
  return undefined
}

/* A sentence of a note above the folder that names it as `name/`. */
function parentNote(tree: Tree, folder: string): string | undefined {
  for (let up = posix.dirname(folder); up !== '.'; up = posix.dirname(up)) {
    const quoted = `${folder.slice(up.length + 1)}/`
    const found = sentencesOf(tree.notes.get(up) ?? '').find((s) => s.refs.includes(quoted))
    if (found) return found.said
  }
  return undefined
}

export function purposeOf(root: string, tree: Tree, folder: string): string {
  return rootNote(tree, folder) ?? opening(readme(root, folder)) ?? opening(tree.notes.get(folder)) ?? parentNote(tree, folder) ?? ''
}

/* Without a folder, the tree two deep; with one, all of it, and the files of a folder that has no folders. */
export function mapLines(root: string, index: Index, asked?: string): string[] {
  const tree = treeOf(root, index)
  const top = asked === undefined ? '' : inTree(root, asked)
  const folders = [...tree.files.keys()].filter((f) => (top ? f === top || f.startsWith(`${top}/`) : f.split('/').length <= 2)).sort()
  if (folders.length === 0) return [`no folder ${asked} under src, scripts or tests`]
  const lines = folders.map((folder) => `${folder}/ (${tree.files.get(folder)?.length ?? 0})  ${clip(purposeOf(root, tree, folder).replace(/`/g, ''))}`.trimEnd())
  if (!top || folders.length > 1) return lines
  const files = [...(tree.files.get(top) ?? [])].sort((a, b) => (a.path < b.path ? -1 : 1))
  return [...lines, ...files.map((e) => `  ${posix.basename(e.path)}  ${clip(e.what, 90)}`)]
}
