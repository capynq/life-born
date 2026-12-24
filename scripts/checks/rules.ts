import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { applyMoves, changesOf, compare, formatList, parseList, parseMoves, problemsOf, rewrite, warningsOf, type Comparison, type Entry } from './rules/ledger'
import { LIST_FILE } from './rules/limits.constants'
import { measure, type Measured } from './rules/measure'

/* The code rules of bun run check: sizes, folders and bad practices, against a list of today's breaks that may only shrink (scripts/CLAUDE.md, Code rules). */

export interface Options {
  write?: boolean
  acceptNew?: boolean
  /* The text of a file of `old new` lines. */
  moves?: string
  foldersMayGrow?: boolean
}

export interface Outcome {
  lines: string[]
  ok: boolean
}

const REFUSED = 'nothing written: split or fix these first; for moved or renamed files add --moved <file>: `old new` lines, or what `git diff HEAD --name-status -M` prints with the moves staged'

const compareNow = (root: string, entries: Entry[], measured: Measured, options: Options): Comparison =>
  compare(entries, measured.breaks, { exists: (file) => existsSync(join(root, file)), unread: measured.unread, foldersMayGrow: options.foldersMayGrow })

/* All or nothing: a half written list would drop the allowance of a file that was renamed, before `--moved` could say where it went. */
function writeList(root: string, listed: Entry[], measured: Measured, options: Options): Outcome {
  const { moves, skipped } = parseMoves(options.moves ?? '')
  const passed = skipped.map((line) => `the moves file, passed over as no rename: ${line}`)
  if (options.moves !== undefined && moves.length === 0) return { lines: [...passed, 'the moves file names no move', REFUSED], ok: false }
  const entries = applyMoves(listed, moves)
  const comparison = compareNow(root, entries, measured, options)
  const next = rewrite(comparison, entries, options.acceptNew === true)
  const refused = { added: comparison.added.filter((b) => next.refused.includes(b)), raised: comparison.raised.filter((p) => next.refused.includes(p.found)), lost: comparison.lost }
  const blocked = [...measured.problems, ...problemsOf(refused)]
  if (blocked.length > 0) return { lines: [...passed, ...blocked, REFUSED], ok: false }
  const path = join(root, LIST_FILE)
  /* Others read the list while it is written. */
  writeFileSync(`${path}.tmp`, formatList(next.entries))
  renameSync(`${path}.tmp`, path)
  const summary = `wrote ${next.entries.length} lines: ${comparison.moved.length} followed their code to a new path, ${comparison.gone.length} dropped`
  return { lines: [...passed, ...changesOf(listed, next.entries), summary], ok: true }
}

export function checkRules(root: string, options: Options = {}): Outcome {
  const path = join(root, LIST_FILE)
  const listed = parseList(existsSync(path) ? readFileSync(path, 'utf8') : '')
  const measured = measure(root)
  if (options.write) return writeList(root, listed, measured, options)
  const comparison = compareNow(root, listed, measured, options)
  const problems = [...measured.problems, ...problemsOf(comparison)]
  return { lines: [...problems, ...warningsOf(comparison)], ok: problems.length === 0 }
}

export interface Snapshot {
  tree: string
  files: string[]
  temp: string
  copy: string
}

export interface TreeGit {
  run: (args: string[], options?: { index?: string }) => Promise<string>
}

/* For `land`, just before its commit: the list that goes in is written from the very files being committed, so no line of other unlanded work goes with it. */
export async function withTightList<T extends Snapshot>(git: TreeGit, frozen: T): Promise<T> {
  const list = join(frozen.copy, LIST_FILE)
  if (!existsSync(list)) return frozen
  const outcome = checkRules(frozen.copy, { write: true })
  if (!outcome.ok) throw new Error(`not landed: the code rules fail on the files to be committed\n${outcome.lines.join('\n')}`)
  const index = join(frozen.temp, 'index-rules')
  await git.run(['read-tree', frozen.tree], { index })
  const blob = await git.run(['hash-object', '-w', list])
  await git.run(['update-index', '--add', '--cacheinfo', `100644,${blob},${LIST_FILE}`], { index })
  const tree = await git.run(['write-tree'], { index })
  return tree === frozen.tree ? frozen : { ...frozen, tree, files: [...new Set([...frozen.files, LIST_FILE])].sort() }
}

/* For `land`: what the list about to be committed allows more of than HEAD's does, each said as check says it. The renames are git's own. */
export async function listGrowth(git: TreeGit, frozen: { head: string; tree: string }): Promise<string[]> {
  if ((await git.run(['ls-tree', frozen.head, '--', LIST_FILE])) === '') return []
  const listAt = async (rev: string): Promise<Entry[]> => parseList(await git.run(['show', `${rev}:${LIST_FILE}`]))
  const renames = (await git.run(['diff-tree', '-r', '-M', '--name-status', frozen.head, frozen.tree])).split('\n').filter((line) => line.startsWith('R'))
  const paths = new Set((await git.run(['ls-tree', '-r', '--name-only', frozen.tree])).split('\n'))
  const { moves } = parseMoves(renames.join('\n'))
  const before = applyMoves(await listAt(frozen.head), moves)
  /* A list that was not named still has the old paths: `withTightList` moves them as it writes it. */
  const after = applyMoves(await listAt(frozen.tree), moves)
  const comparison = compare(before, after, { exists: (file) => paths.has(file), unread: [], foldersMayGrow: false })
  const { refused } = rewrite(comparison, before, false)
  return problemsOf({ added: comparison.added.filter((b) => refused.includes(b)), raised: comparison.raised.filter((p) => refused.includes(p.found)), lost: [] })
}

/* The text of the file after `--moved`, undefined without the flag. */
function movesOf(args: string[]): string | undefined {
  const at = args.indexOf('--moved')
  if (at < 0) return undefined
  const file = args[at + 1]
  if (file && !file.startsWith('--') && existsSync(file)) return readFileSync(file, 'utf8')
  process.stdout.write('--moved needs a file of `old new` lines after it\n')
  process.exit(1)
}

if (import.meta.main) {
  const args = process.argv.slice(2)
  const outcome = checkRules(process.cwd(), { write: args.includes('--write-limits'), acceptNew: args.includes('--accept-new'), moves: movesOf(args) })
  if (outcome.lines.length > 0) process.stdout.write(`${outcome.lines.join('\n')}\n`)
  process.exit(outcome.ok ? 0 : 1)
}
