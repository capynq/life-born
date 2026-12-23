import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseSync, Visitor } from 'rolldown/utils'

/* A test that would never run fails here: a test file verify does not collect (it takes tests/ ... .test.ts only), and a `.only` that silences the rest of its file. */

type Node = any

const SKIPPED = ['node_modules', 'dist', 'out']
const TEST_NAME = /[._](test|spec)\.[cm]?[jt]sx?$/
const RUNNERS = ['test', 'it', 'describe']

function walk(root: string, dir = ''): string[] {
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const name = dir ? `${dir}/${entry.name}` : entry.name
    if (!entry.isDirectory()) return [name]
    return SKIPPED.includes(entry.name) || entry.name.startsWith('.') ? [] : walk(root, name)
  })
}

const collected = (file: string): boolean => file.startsWith('tests/') && file.endsWith('.test.ts')

/* The name a chain like `test.skipIf(x).only` starts from. */
function rootName(node: Node): string {
  if (node.type === 'MemberExpression') return rootName(node.object)
  if (node.type === 'CallExpression') return rootName(node.callee)
  return node.type === 'Identifier' ? node.name : ''
}

function focused(root: string, file: string): string[] {
  const text = readFileSync(join(root, file), 'utf8')
  if (!text.includes('only')) return []
  const found: string[] = []
  new Visitor({
    MemberExpression(node: Node) {
      if (node.property.name !== 'only' || !RUNNERS.includes(rootName(node.object))) return
      const line = text.slice(0, node.property.start).split('\n').length
      found.push(`${file}:${line}: ${rootName(node.object)}.only silences the other tests`)
    },
  } as never).visit(parseSync(file, text).program as never)
  return found
}

export function testProblems(root: string): string[] {
  const files = walk(root).sort()
  const strays = files.filter((f) => TEST_NAME.test(f) && !collected(f)).map((f) => `${f}: verify never runs it; a test is tests/<name>.test.ts`)
  return [...strays, ...files.filter((f) => f.startsWith('tests/') && /\.tsx?$/.test(f)).flatMap((f) => focused(root, f))]
}

if (import.meta.main) {
  const found = testProblems(process.cwd())
  if (found.length > 0) {
    console.log(found.join('\n'))
    process.exit(1)
  }
}
