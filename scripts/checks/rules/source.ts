import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseSync } from 'rolldown/utils'
import { isNode, type Node } from './ast'

/* The files of the repo and their syntax trees, read with the parser vite already ships. Paths are repo relative with forward slashes. */

export interface Comment {
  value: string
  start: number
  end: number
}

export interface Source {
  file: string
  text: string
  program: Node
  comments: Comment[]
  lineOf: (at: number) => number
}

export function filesUnder(root: string, dir: string): string[] {
  let entries
  try {
    entries = readdirSync(join(root, dir), { withFileTypes: true })
  } catch {
    /* a folder that is not there holds no files */
    return []
  }
  return entries.flatMap((entry) => {
    const path = `${dir}/${entry.name}`
    if (!entry.isDirectory()) return [path]
    return entry.name === 'node_modules' || entry.name.startsWith('.') ? [] : filesUnder(root, path)
  })
}

function lineFinder(text: string): (at: number) => number {
  const breaks: number[] = []
  for (let at = text.indexOf('\n'); at >= 0; at = text.indexOf('\n', at + 1)) breaks.push(at)
  return (at) => {
    let low = 0
    let high = breaks.length
    while (low < high) {
      const middle = (low + high) >> 1
      if (breaks[middle] < at) low = middle + 1
      else high = middle
    }
    return low + 1
  }
}

/* null when the file does not parse: typecheck says why, and the rules then leave it alone. */
export function readSource(root: string, file: string): Source | null {
  const text = readFileSync(join(root, file), 'utf8')
  const parsed = parseSync(file, text)
  const program: unknown = parsed.program
  if (parsed.errors.length > 0 || !isNode(program)) return null
  return { file, text, program, comments: parsed.comments, lineOf: lineFinder(text) }
}
