import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

/* No line comments in src, tests, scripts or the config files at the root: two slashes fail unless they are part of a web address, an escaped slash in a pattern, or a tool directive. */

const DIRS = ['src', 'tests', 'scripts']
const SLASHES = '/'.repeat(2)
const ADDRESS = /\b(https?|wss?|file|ftp):\/\/[^\s'"`<>)]*/g
const ESCAPED = /\\\//g
const ROOT_CODE = /\.[cm]?[jt]s$/
const DIRECTIVE = new RegExp(`${SLASHES} (eslint|@ts-|prettier)|${SLASHES}/ <`)

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) return name === 'node_modules' ? [] : walk(full)
    return [full]
  })
}

export function lineComments(root: string): string[] {
  const atRoot = readdirSync(root, { withFileTypes: true }).filter((e) => e.isFile() && ROOT_CODE.test(e.name)).map((e) => join(root, e.name))
  return [...atRoot, ...DIRS.flatMap((dir) => walk(join(root, dir)))].flatMap((file) => {
    const text = readFileSync(file, 'utf8')
    if (text.includes('\0') || !text.includes(SLASHES)) return []
    const name = relative(root, file).split(sep).join('/')
    return text.split('\n').flatMap((line, i) => (line.replace(ADDRESS, '').replace(ESCAPED, '').includes(SLASHES) && !DIRECTIVE.test(line) ? [`${name}:${i + 1}: ${line.trim().slice(0, 80)}`] : []))
  })
}

if (import.meta.main) {
  const found = lineComments(process.cwd())
  if (found.length > 0) {
    console.log(found.join('\n'))
    process.exit(1)
  }
}
