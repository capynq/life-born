import { dirname } from 'node:path'
import { listAt, type Node } from './ast'
import { habitsOf } from './habits'
import { CLOCK_ALLOWED, CODE_DIRS, CODE_FILE, CONSTANTS_FILE, DECLARATION_FILE, FOLDER_DIRS, FOLDER_FILE, ONLY_IN, RULES, type RuleId } from './limits.constants'
import { classCount, exportCount } from './module'
import { filesUnder, readSource, type Source } from './source'
import { parameterCount, shapeOf, unitsOf } from './units'

/* Everything in the repo that is over a limit now. */

export const NO_NAME = '-'

export interface Break {
  rule: RuleId
  file: string
  /* The function, or NO_NAME for a rule about a whole file or folder. */
  name: string
  value: number
  /* Of the code that is over, so that it is known again under another path. NO_NAME for a folder. */
  print: string
  line?: number
}

export interface Measured {
  breaks: Break[]
  /* Files that did not parse: their list entries are neither held nor gone. */
  unread: string[]
  problems: string[]
}

function over(found: Break): Break[] {
  const only = ONLY_IN[found.rule]
  return found.value > RULES[found.rule].limit && (!only || only.test(found.file)) ? [found] : []
}

const printOf = (code: string): string => Bun.hash(code.replace(/\s+/g, '')).toString(36)
const codeOf = (source: Source, node: Node): string => source.text.slice(node.start, node.end)

/* A file without the statements that name other files: a move changes only those. */
const fileCode = (source: Source): string =>
  listAt(source.program, 'body')
    .filter((statement) => !statement.source)
    .map((statement) => codeOf(source, statement))
    .join('')

function functionBreaks(source: Source, print: () => string): Break[] {
  const units = unitsOf(source.program)
  const nodes = new Set(units.map((u) => u.node))
  const perUnit = units.flatMap(({ name, node }) => {
    const line = source.lineOf(node.start)
    const shape = shapeOf(node, nodes)
    const measures: [RuleId, number][] = [
      ['function-lines', source.lineOf(node.end) - line + 1],
      ['parameters', parameterCount(node)],
      ['nesting', shape.nesting],
      ['complexity', shape.complexity],
    ]
    return measures.flatMap(([rule, value]) => over({ rule, file: source.file, name, value, line, print: '' })).map((found) => ({ ...found, print: printOf(codeOf(source, node)) }))
  })
  const count = over({ rule: 'file-functions', file: source.file, name: NO_NAME, value: units.filter((u) => u.counted).length, print: '' })
  return [...perUnit, ...count.map((found) => ({ ...found, print: print() }))]
}

export function fileBreaks(source: Source): Break[] {
  const { file } = source
  let printed = ''
  const print = (): string => (printed ||= printOf(fileCode(source)))
  const whole = (rule: RuleId, value: number, line?: number): Break[] => over({ rule, file, name: NO_NAME, value, line, print: '' }).map((found) => ({ ...found, print: print() }))
  const habits = [...habitsOf(source)].flatMap(([rule, lines]) => whole(rule, lines.length - (rule === 'clock' ? (CLOCK_ALLOWED[file]?.calls ?? 0) : 0), lines[0]))
  return [
    ...functionBreaks(source, print),
    ...whole('file-classes', classCount(source)),
    ...(CONSTANTS_FILE.test(file) ? [] : whole('file-exports', exportCount(source.program))),
    ...habits,
  ]
}

function folderBreaks(root: string): Break[] {
  const counts = new Map<string, number>()
  for (const file of FOLDER_DIRS.flatMap((dir) => filesUnder(root, dir))) {
    if (FOLDER_FILE.test(file)) counts.set(dirname(file), (counts.get(dirname(file)) ?? 0) + 1)
  }
  return [...counts].flatMap(([file, value]) => over({ rule: 'folder-files', file, name: NO_NAME, value, print: NO_NAME }))
}

/* An allowance that lets by more than its file does is an entry that is gone. A file that is not there is the test's to see. */
function spareAllowances(sources: Source[]): string[] {
  const calls = new Map(sources.filter((s) => s.file in CLOCK_ALLOWED).map((s) => [s.file, habitsOf(s).get('clock')?.length ?? 0]))
  return Object.entries(CLOCK_ALLOWED)
    .filter(([file, allowed]) => (calls.get(file) ?? allowed.calls) < allowed.calls)
    .map(([file, allowed]) => `${file}: ${calls.get(file)} clock calls, CLOCK_ALLOWED in limits.constants.ts names ${allowed.calls}: lower it`)
}

export function measure(root: string): Measured {
  const files = CODE_DIRS.flatMap((dir) => filesUnder(root, dir)).filter((file) => CODE_FILE.test(file) && !DECLARATION_FILE.test(file))
  const sources: Source[] = []
  const unread: string[] = []
  for (const file of files) {
    const source = readSource(root, file)
    if (source) sources.push(source)
    else unread.push(file)
  }
  return {
    breaks: [...folderBreaks(root), ...sources.flatMap(fileBreaks)],
    unread,
    problems: [...unread.map((file) => `${file}: does not parse, the rules could not read it`), ...spareAllowances(sources)],
  }
}
