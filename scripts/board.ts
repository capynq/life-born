import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const TASKS_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'tasks')
export const BOARD_FILE = 'BOARD.md'
const DONE_LIMIT = 25

export const KINDS = ['task', 'bug', 'idea'] as const
export const STATUSES = ['idea', 'backlog', 'next', 'doing', 'review', 'done', 'dropped'] as const
export const PRIORITIES = ['P0', 'P1', 'P2', 'P3'] as const
export const SIZES = ['S', 'M', 'L', 'XL'] as const

export type Kind = (typeof KINDS)[number]
export type Status = (typeof STATUSES)[number]
export type Priority = (typeof PRIORITIES)[number]
export type Size = (typeof SIZES)[number]

export interface Task {
  id: string
  num: number
  title: string
  kind: Kind
  status: Status
  priority: Priority
  size: Size
  area: string[]
  depends: string[]
  owner: string
  created: string
  done: string
  file: string
}

export interface Entry {
  file: string
  text: string
}

export interface ParseResult {
  task: Task | null
  errors: string[]
}

const FIELDS = ['id', 'title', 'kind', 'status', 'priority', 'size', 'area', 'depends', 'owner', 'created', 'done'] as const
const NEW_FLAGS = ['kind', 'priority', 'status', 'size', 'area'] as const
const ID_PATTERN = /^LB-\d+$/
const FILE_PATTERN = /^(LB-\d+)-[a-z0-9]+(?:-[a-z0-9]+)*\.md$/
const AREA_PATTERN = /^[a-z][a-z0-9-]*$/
const DONE_PATTERN = /^\d{4}-\d{2}-\d{2}( [0-9a-f]{7,40})?$/

function oneOf<T extends string>(list: readonly T[], value: string): boolean {
  return (list as readonly string[]).includes(value)
}

function isDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const time = Date.parse(`${value}T00:00:00Z`)
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === value
}

function parseList(value: string): string[] | null {
  if (!value.startsWith('[') || !value.endsWith(']')) return null
  return value
    .slice(1, -1)
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item !== '')
}

function readFields(lines: string[], file: string): { values: Map<string, string>; errors: string[] } {
  const values = new Map<string, string>()
  const errors: string[] = []
  for (const line of lines) {
    if (line.trim() === '') continue
    const match = /^([a-z_]+):(.*)$/.exec(line)
    if (!match) {
      errors.push(`${file}: bad line "${line}"`)
      continue
    }
    const [, key, value] = match
    if (!oneOf(FIELDS, key)) errors.push(`${file}: unknown field "${key}"`)
    else if (values.has(key)) errors.push(`${file}: duplicate field "${key}"`)
    else values.set(key, value.trim())
  }
  for (const field of FIELDS) {
    if (!values.has(field)) errors.push(`${file}: missing field "${field}"`)
  }
  return { values, errors }
}

function fieldErrors(values: Map<string, string>): string[] {
  const get = (field: string) => values.get(field) ?? ''
  const area = parseList(get('area'))
  const depends = parseList(get('depends'))
  const done = get('done')
  const errors: string[] = []
  if (!ID_PATTERN.test(get('id'))) errors.push(`bad id "${get('id')}" (want LB-<n>)`)
  if (get('title') === '') errors.push('title is empty')
  if (!oneOf(KINDS, get('kind'))) errors.push(`bad kind "${get('kind')}" (want ${KINDS.join(' | ')})`)
  if (!oneOf(STATUSES, get('status'))) errors.push(`bad status "${get('status')}" (want ${STATUSES.join(' | ')})`)
  if (!oneOf(PRIORITIES, get('priority'))) errors.push(`bad priority "${get('priority')}" (want ${PRIORITIES.join(' | ')})`)
  if (!oneOf(SIZES, get('size'))) errors.push(`bad size "${get('size')}" (want ${SIZES.join(' | ')})`)
  if (area === null || area.some((item) => !AREA_PATTERN.test(item))) errors.push(`bad area "${get('area')}" (want [lower-case, words])`)
  if (depends === null || depends.some((item) => !ID_PATTERN.test(item))) {
    errors.push(`bad depends "${get('depends')}" (want [LB-<n>, ...])`)
  }
  if (!isDate(get('created'))) errors.push(`bad created "${get('created')}" (want YYYY-MM-DD)`)
  if (done !== '' && (!DONE_PATTERN.test(done) || !isDate(done.slice(0, 10)))) {
    errors.push(`bad done "${done}" (want YYYY-MM-DD commit, or empty)`)
  }
  if (get('status') === 'done' && done === '') errors.push('status done needs a done date and commit')
  if (get('status') !== 'done' && done !== '') errors.push('done is set but status is not done')
  if (get('status') === 'doing' && get('owner') === '') errors.push('status doing needs an owner')
  return errors
}

export function parseTask(text: string, file: string): ParseResult {
  const lines = text.split('\n').map((line) => line.replace(/\r$/, ''))
  if (lines[0] !== '---') return { task: null, errors: [`${file}: frontmatter must start with ---`] }
  const end = lines.indexOf('---', 1)
  if (end < 0) return { task: null, errors: [`${file}: frontmatter is not closed with ---`] }
  const { values, errors } = readFields(lines.slice(1, end), file)
  if (errors.length > 0) return { task: null, errors }
  const invalid = fieldErrors(values).map((message) => `${file}: ${message}`)
  if (invalid.length > 0) return { task: null, errors: invalid }
  const get = (field: string) => values.get(field) ?? ''
  const task: Task = {
    id: get('id'),
    num: Number(get('id').slice(3)),
    title: get('title'),
    kind: get('kind') as Kind,
    status: get('status') as Status,
    priority: get('priority') as Priority,
    size: get('size') as Size,
    area: parseList(get('area')) ?? [],
    depends: parseList(get('depends')) ?? [],
    owner: get('owner'),
    created: get('created'),
    done: get('done'),
    file,
  }
  return { task, errors: [] }
}

export function byOrder(a: Task, b: Task): number {
  return PRIORITIES.indexOf(a.priority) - PRIORITIES.indexOf(b.priority) || a.num - b.num
}

export function readEntries(dir: string): Entry[] {
  return readdirSync(dir)
    .filter((file) => /^LB-\d+-.*\.md$/.test(file))
    .sort()
    .map((file) => ({ file, text: readFileSync(join(dir, file), 'utf8') }))
}

export function checkEntries(entries: Entry[]): { tasks: Task[]; errors: string[] } {
  const errors: string[] = []
  const tasks: Task[] = []
  const seen = new Map<string, string>()
  for (const { file, text } of entries) {
    const name = FILE_PATTERN.exec(file)
    if (!name) errors.push(`${file}: filename must be LB-<n>-<slug>.md with a lower-case slug`)
    const parsed = parseTask(text, file)
    errors.push(...parsed.errors)
    const task = parsed.task
    if (!task) continue
    if (name && name[1] !== task.id) errors.push(`${file}: filename says ${name[1]} but id is ${task.id}`)
    const other = seen.get(task.id)
    if (other) errors.push(`${file}: duplicate id ${task.id} (also in ${other})`)
    else seen.set(task.id, file)
    tasks.push(task)
  }
  for (const task of tasks) {
    for (const dep of task.depends) {
      if (!seen.has(dep)) errors.push(`${task.file}: depends on ${dep}, which does not exist`)
    }
  }
  return { tasks: tasks.sort(byOrder), errors }
}

const cell = (text: string) => text.replace(/\|/g, '\\|')

function row(task: Task, byId: Map<string, Task>): string {
  const deps = task.depends.map((id) => {
    const target = byId.get(id)
    return target ? `[${id}](${target.file})` : id
  })
  const area = task.area.length > 0 ? task.area.join(', ') : '-'
  return `| [${task.id}](${task.file}) | ${cell(task.title)} | ${task.priority} | ${task.size} | ${area} | ${deps.join(', ') || '-'} |`
}

function section(heading: string, rows: Task[], byId: Map<string, Task>): string[] {
  if (rows.length === 0) return [heading, '', '_None._', '']
  return [
    heading,
    '',
    '| ID | Title | Priority | Size | Area | Depends |',
    '| --- | --- | --- | --- | --- | --- |',
    ...rows.map((task) => row(task, byId)),
    '',
  ]
}

export function renderBoard(tasks: Task[]): string {
  const byId = new Map(tasks.map((task) => [task.id, task]))
  const withStatus = (status: Status) => tasks.filter((task) => task.status === status).sort(byOrder)
  const done = tasks
    .filter((task) => task.status === 'done')
    .sort((a, b) => b.done.localeCompare(a.done) || b.num - a.num)
  const shown = done.slice(0, DONE_LIMIT)
  return [
    '# Life-Born task board',
    '',
    'This file is generated by `bun run board` from the task files in this folder. Do not edit it by hand: run `bun run board` to regenerate it. How to add and move tasks is in [README.md](README.md).',
    '',
    ...section(`## Doing (${withStatus('doing').length})`, withStatus('doing'), byId),
    ...section(`## Review (${withStatus('review').length})`, withStatus('review'), byId),
    ...section(`## Next (${withStatus('next').length})`, withStatus('next'), byId),
    ...section(`## Backlog (${withStatus('backlog').length})`, withStatus('backlog'), byId),
    ...section(`## Ideas (${withStatus('idea').length})`, withStatus('idea'), byId),
    ...section(`## Done (${done.length > DONE_LIMIT ? `last ${DONE_LIMIT} of ${done.length}` : done.length})`, shown, byId),
    `## Dropped (${withStatus('dropped').length})`,
    '',
    `${withStatus('dropped').length} dropped tasks are not listed. Find them with \`grep -l "^status: dropped" tasks/LB-*.md\`.`,
    '',
  ].join('\n')
}

export function checkBoard(dir: string, tasks: Task[]): string[] {
  const path = join(dir, BOARD_FILE)
  const current = existsSync(path) ? readFileSync(path, 'utf8') : ''
  return current === renderBoard(tasks) ? [] : [`${BOARD_FILE} is stale; run bun run board to regenerate it`]
}

export function nextId(entries: Entry[]): string {
  const highest = entries.reduce((max, entry) => {
    const match = /^LB-(\d+)-/.exec(entry.file)
    return match ? Math.max(max, Number(match[1])) : max
  }, 0)
  return `LB-${highest + 1}`
}

export function slugify(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50)
    .replace(/-+$/, '')
  return slug || 'task'
}

export function newTaskText(f: { id: string; title: string; kind: Kind; status: Status; priority: Priority; size: Size; area: string[]; created: string }): string {
  const head = [`id: ${f.id}`, `title: ${f.title}`, `kind: ${f.kind}`, `status: ${f.status}`, `priority: ${f.priority}`, `size: ${f.size}`, `area: [${f.area.join(', ')}]`, 'depends: []', 'owner:', `created: ${f.created}`, 'done:']
  return ['---', ...head, '---', '## Why', '', '## Done when', '', '## Notes', ''].join('\n')
}

function report(problems: string[]): number {
  for (const problem of problems) console.error(problem)
  console.error(`${problems.length} problem(s)`)
  return 1
}

function load(): { tasks: Task[]; errors: string[] } {
  return checkEntries(readEntries(TASKS_DIR))
}

function build(): number {
  const { tasks, errors } = load()
  if (errors.length > 0) return report(errors)
  writeFileSync(join(TASKS_DIR, BOARD_FILE), renderBoard(tasks))
  console.log(`wrote tasks/${BOARD_FILE} with ${tasks.length} tasks`)
  return 0
}

function verify(): number {
  const { tasks, errors } = load()
  const problems = [...errors, ...checkBoard(TASKS_DIR, tasks)]
  if (problems.length > 0) return report(problems)
  console.log(`ok: ${tasks.length} tasks, ${BOARD_FILE} is current`)
  return 0
}

function createTask(args: string[]): number {
  const usage = 'usage: bun run board new "Title" [--kind task|bug|idea] [--priority P0-P3] [--status s] [--size S|M|L|XL] [--area a,b]'
  const words: string[] = []
  const opts: Record<string, string> = {}
  for (let i = 0; i < args.length; i++) {
    if (!args[i].startsWith('--')) {
      words.push(args[i])
      continue
    }
    const key = args[i].slice(2)
    if (!oneOf(NEW_FLAGS, key)) return report([`unknown option --${key}`, usage])
    opts[key] = args[++i] ?? ''
  }
  const title = words.join(' ').trim()
  if (title === '' || title.includes('\n')) return report([usage])
  const kind = (opts.kind ?? 'task') as Kind
  const status = (opts.status ?? (kind === 'idea' ? 'idea' : 'backlog')) as Status
  const priority = (opts.priority ?? 'P2') as Priority
  const size = (opts.size ?? 'M') as Size
  const area = (opts.area ?? '').split(',').map((item) => item.trim()).filter((item) => item !== '')
  const bad = [
    oneOf(KINDS, kind) ? '' : `bad --kind ${kind}`,
    oneOf(STATUSES, status) ? '' : `bad --status ${status}`,
    oneOf(PRIORITIES, priority) ? '' : `bad --priority ${priority}`,
    oneOf(SIZES, size) ? '' : `bad --size ${size}`,
    area.every((item) => AREA_PATTERN.test(item)) ? '' : `bad --area ${opts.area}`,
  ].filter((item) => item !== '')
  if (bad.length > 0) return report(bad)
  const id = nextId(readEntries(TASKS_DIR))
  const file = `${id}-${slugify(title)}.md`
  const created = new Date().toLocaleDateString('sv-SE')
  const text = newTaskText({ id, title, kind, status, priority, size, area, created })
  writeFileSync(join(TASKS_DIR, file), text, { flag: 'wx' })
  console.log(`created tasks/${file}`)
  return build()
}

export function main(argv: string[]): number {
  const [command, ...rest] = argv
  if (command === undefined) return build()
  if (command === 'check') return verify()
  if (command === 'new') return createTask(rest)
  console.error('usage: bun run board [check | new "Title" [--kind k] [--priority p] [--status s] [--size z] [--area a,b]]')
  return 2
}

if (import.meta.main) process.exit(main(process.argv.slice(2)))
