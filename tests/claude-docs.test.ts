import { describe, expect, test } from 'bun:test'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'

/* The instruction files stay small (the root one loads into every session, an area one with every file of its folder) and name only things that exist. */

const ROOT = resolve(import.meta.dir, '..')
const ROOT_LIMIT = 8 * 1024
const AREA_LIMIT = 10 * 1024
const SKIPPED_DIRS = new Set(['.git', 'node_modules', 'dist', 'out'])
const TOP_DIRS = /^(src|scripts|tests|docs|tasks|public|\.claude)[/]/
const NAMED_FILE = /\.(ts|md|mjs|json|css|html)$/
const NOT_A_REPO_PATH = /[<>$=…]|^[~/]|^https?:|^(node_modules|out|dist)\//

function walk(dir: string): string[] {
  return readdirSync(join(ROOT, dir)).flatMap((name) => {
    if (SKIPPED_DIRS.has(name)) return []
    const path = dir === '' ? name : `${dir}/${name}`
    return statSync(join(ROOT, path)).isDirectory() ? [`${path}/`, ...walk(path)] : [path]
  })
}

const entries = walk('')
const areaDocs = entries.filter(
  (path) => /^(src|scripts|tests)\/.*CLAUDE\.md$/.test(path) || /^\.claude\/(rules|agents)\/.*\.md$/.test(path) || /^\.claude\/skills\/.*\.md$/.test(path),
)
const docs = ['CLAUDE.md', 'docs/handoff.md', ...areaDocs]
const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8')
const bytes = (path: string): number => statSync(join(ROOT, path)).size

function globPattern(glob: string): string {
  return glob
    .split('**/')
    .map((part) => part.split('**').map((piece) => piece.split('*').map(escapeRegex).join('[^/]*')).join('.*'))
    .join('(.*/)?')
}

function escapeRegex(text: string): string {
  return text.replace(/[.+?^${}()|[\]\\]/g, '\\$&')
}

function expandBraces(glob: string): string[] {
  const braces = /\{([^{}]*)\}/.exec(glob)
  if (braces === null) return [glob]
  return braces[1].split(',').flatMap((choice) => expandBraces(glob.replace(braces[0], choice)))
}

function exists(name: string): boolean {
  const anchored = TOP_DIRS.test(name)
  const pattern = new RegExp(`${anchored ? '^' : '(^|/)'}${globPattern(name.replace(/\/$/, ''))}/?$`)
  return entries.some((entry) => pattern.test(entry))
}

const quotedSpans = (text: string): string[] => [...text.matchAll(/`([^`\n]+)`/g)].map((match) => match[1])

function namedPaths(text: string): string[] {
  const quoted = quotedSpans(text)
  const linked = [...text.matchAll(/\]\(([^)#\s]+)\)/g)].map((match) => match[1].replace(/^(\.\.\/)+/, ''))
  return [...quoted, ...linked]
    .flatMap((span) => span.split(/\s+/))
    .map((word) => word.replace(/^[("']+|[)"',.;:]+$/g, ''))
    .filter((word) => !NOT_A_REPO_PATH.test(word))
    .filter((word) => NAMED_FILE.test(word) || TOP_DIRS.test(word) || /^[\w-]+\/$/.test(word))
}

describe('instruction files', () => {
  test('the root CLAUDE.md is at most 8 KB', () => {
    expect(bytes('CLAUDE.md')).toBeLessThanOrEqual(ROOT_LIMIT)
  })

  test('each area, agent and skill file is at most 10 KB', () => {
    expect(areaDocs.length).toBeGreaterThan(0)
    expect(areaDocs.filter((path) => bytes(path) > AREA_LIMIT)).toEqual([])
  })

  test('every file and folder they name exists', () => {
    const missing = docs.flatMap((doc) => namedPaths(read(doc)).filter((name) => !exists(name)).map((name) => `${doc}: ${name}`))
    expect(missing).toEqual([])
  })

  test('every bun run script they name is in package.json', () => {
    const scripts = Object.keys((JSON.parse(read('package.json')) as { scripts: Record<string, string> }).scripts)
    const missing = docs.flatMap((doc) =>
      quotedSpans(read(doc))
        .flatMap((span) => [...span.matchAll(/bun run ([a-z][\w-]*)/g)])
        .filter((match) => !scripts.includes(match[1]))
        .map((match) => `${doc}: ${match[1]}`),
    )
    expect(missing).toEqual([])
  })

  test('every rule path pattern matches a file', () => {
    const rules = areaDocs.filter((path) => path.startsWith('.claude/rules/'))
    const unmatched = rules.flatMap((rule) =>
      [...read(rule).matchAll(/^ {2}- "([^"]+)"$/gm)]
        .flatMap((match) => expandBraces(match[1]))
        .filter((glob) => !entries.some((entry) => new RegExp(`^${globPattern(glob)}$`).test(entry)))
        .map((glob) => `${rule}: ${glob}`),
    )
    expect(rules.length).toBeGreaterThan(0)
    expect(unmatched).toEqual([])
  })
})
