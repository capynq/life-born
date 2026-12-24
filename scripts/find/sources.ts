import { existsSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { DOC_DIRS, SKIPPED_DIRS, SOURCE_DIRS } from './find.constants'

/* The files the index is made from, and one value that changes when any of them is added, removed, moved or written. */

export interface Source {
  path: string
  stamp: string
}

function walk(root: string, dir: string, wanted: RegExp, out: Source[]): void {
  if (!existsSync(join(root, dir))) return
  for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
    const path = `${dir}/${entry.name}`
    if (entry.isDirectory()) {
      if (!SKIPPED_DIRS.has(entry.name)) walk(root, path, wanted, out)
    } else if (wanted.test(entry.name)) add(root, path, out)
  }
}

function add(root: string, path: string, out: Source[]): void {
  const stat = statSync(join(root, path), { throwIfNoEntry: false })
  /* A link to a folder, or to nothing, is not read. */
  if (stat?.isFile()) out.push({ path, stamp: `${stat.mtimeMs}:${stat.size}` })
}

export function listSources(root: string): Source[] {
  const out: Source[] = []
  for (const dir of SOURCE_DIRS) walk(root, dir, /\.(ts|mjs|md)$/, out)
  for (const dir of DOC_DIRS) walk(root, dir, /\.md$/, out)
  if (existsSync(join(root, 'CLAUDE.md'))) add(root, 'CLAUDE.md', out)
  return out.sort((a, b) => (a.path < b.path ? -1 : 1))
}

export function signatureOf(sources: Source[]): string {
  return String(Bun.hash(sources.map((s) => `${s.path}:${s.stamp}`).join('\n')))
}
