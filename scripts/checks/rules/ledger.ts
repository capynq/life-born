import { basename } from 'node:path'
import { FOLDERS_MAY_GROW, RULES, type Rule, type RuleId } from './limits.constants'
import { NO_NAME, type Break } from './measure'

/* The list of what is over a limit, one sorted line each, and how what is over now compares with it. */

export interface Entry {
  rule: RuleId
  file: string
  name: string
  value: number
  print: string
}

export interface Pair {
  entry: Entry
  found: Break
}

export interface Comparison {
  /* At or under its number, in the file the list names. */
  held: Pair[]
  /* The same, found under another path. */
  moved: Pair[]
  raised: Pair[]
  /* A listed folder that grew while folders may. */
  grown: Pair[]
  added: Break[]
  gone: Entry[]
  /* The gone whose path is gone too: what a new break may have been before it moved. */
  lost: Entry[]
}

const HEADER = '# Over a limit today: rule, file or folder, function, number, print of the code. A number may only go down. Written by: bun scripts/checks/rules.ts --write-limits'

export function parseList(text: string): Entry[] {
  const seen = new Set<string>()
  return text.split('\n').flatMap((line, i) => {
    if (line === '' || line.startsWith('#')) return []
    const [rule, file, name, value, print, more] = line.split(' ')
    if (!(rule in RULES) || !print || more !== undefined || !(Number(value) > 0)) throw new Error(`the list, line ${i + 1}: not a rule, a path, a name, a number and a print: ${line}`)
    const entry = { rule: rule as RuleId, file: file.replaceAll('%20', ' '), name, value: Number(value), print }
    if (seen.has(keyOf(entry))) throw new Error(`the list, line ${i + 1}: there already: ${keyOf(entry)}`)
    seen.add(keyOf(entry))
    return [entry]
  })
}

export function formatList(entries: Entry[]): string {
  const lines = entries.map((e) => `${e.rule} ${e.file.replaceAll(' ', '%20')} ${e.name} ${e.value} ${e.print}`).sort()
  return [HEADER, ...lines, ''].join('\n')
}

export interface Moves {
  moves: [string, string][]
  /* Lines that name no rename. */
  skipped: string[]
}

/* Lines of `old new`, files or folders, or of `git diff HEAD --name-status -M`. A tab parts the two where a path has a space. */
export function parseMoves(text: string): Moves {
  const found: Moves = { moves: [], skipped: [] }
  for (const [i, line] of text.split('\n').entries()) {
    const fields = line.split(line.includes('\t') ? /\t+/ : /\s+/).filter((f) => f !== '')
    if (fields.length === 0) continue
    if (/^[AMDT]$/.test(fields[0])) {
      found.skipped.push(line.replace('\t', ' '))
      continue
    }
    if (/^R\d*$/.test(fields[0])) fields.shift()
    if (fields.length !== 2) throw new Error(`the moves file, line ${i + 1}: not an old and a new path: ${line}`)
    const [from, to] = fields.map((f) => f.replace(/\/+$/, ''))
    found.moves.push([from, to])
  }
  return found
}

export function applyMoves(entries: Entry[], moves: [string, string][]): Entry[] {
  const renamed = new Map(moves)
  const folders = [...renamed].sort((a, b) => b[0].length - a[0].length)
  const nowAt = (file: string): string => {
    const folder = folders.find(([from]) => file.startsWith(`${from}/`))
    return renamed.get(file) ?? (folder ? folder[1] + file.slice(folder[0].length) : file)
  }
  return entries.map((e) => ({ ...e, file: nowAt(e.file) }))
}

const keyOf = (e: Omit<Entry, 'print' | 'value'>): string => `${e.rule} ${e.file} ${e.name}`
const bare = (name: string): string => name.replace(/#\d+$/, '')

/* The lines that a new list holds and the old one did not, and those it no longer does, by path and number. */
export function changesOf(before: Entry[], after: Entry[]): string[] {
  const line = (e: Entry): string => `${e.rule} ${e.file} ${e.name} ${e.value}`
  const was = new Map(before.map((e) => [keyOf(e), e.value]))
  const now = new Set(after.map(keyOf))
  return [...after.filter((e) => was.get(keyOf(e)) !== e.value).map((e) => `wrote ${line(e)}`), ...before.filter((e) => !now.has(keyOf(e))).map((e) => `dropped ${line(e)}`)]
}

/* A break takes over the entry of another path only when that path is gone and the code is the same. A folder never does: `--moved` says where it went. */
function pairMoves(free: Entry[], fresh: Break[], exists: (path: string) => boolean): { moved: Pair[]; added: Break[] } {
  const left = free.filter((e) => e.rule !== 'folder-files' && !exists(e.file))
  const moved: Pair[] = []
  const added: Break[] = []
  for (const found of fresh) {
    const same = left.filter((e) => e.rule === found.rule && e.print === found.print && bare(e.name) === bare(found.name) && e.value >= found.value)
    const entry = same.find((e) => basename(e.file) === basename(found.file)) ?? same[0]
    if (entry) {
      left.splice(left.indexOf(entry), 1)
      moved.push({ entry, found })
    } else added.push(found)
  }
  return { moved, added }
}

export interface Tree {
  exists: (path: string) => boolean
  /* Files that did not parse. */
  unread: string[]
  foldersMayGrow?: boolean
}

export function compare(entries: Entry[], breaks: Break[], tree: Tree): Comparison {
  const listed = new Map(entries.map((e) => [keyOf(e), e]))
  const held: Pair[] = []
  const raised: Pair[] = []
  const grown: Pair[] = []
  const fresh: Break[] = []
  for (const found of breaks) {
    const entry = listed.get(keyOf(found))
    if (!entry) fresh.push(found)
    else {
      listed.delete(keyOf(found))
      const mayGrow = found.rule === 'folder-files' && (tree.foldersMayGrow ?? FOLDERS_MAY_GROW)
      if (found.value <= entry.value) held.push({ entry, found })
      else (mayGrow ? grown : raised).push({ entry, found })
    }
  }
  const free = [...listed.values()].filter((e) => !tree.unread.includes(e.file))
  const { moved, added } = pairMoves(free, fresh, tree.exists)
  const taken = new Set(moved.map((p) => p.entry))
  const gone = free.filter((e) => !taken.has(e))
  return { held, moved, raised, grown, added, gone, lost: gone.filter((e) => !tree.exists(e.file)) }
}

function complaint(found: Break, listed?: number): string {
  const rule: Rule = RULES[found.rule]
  const where = `${found.file}${found.line ? `:${found.line}` : ''}${found.name === NO_NAME ? '' : ` ${found.name}`}`
  const allowed = listed === undefined ? '' : `, the list allows ${listed}`
  return `${where}: ${rule.fix}: ${found.value} ${rule.unit}, the limit is ${rule.limit}${allowed}`
}

/* A file that changed its code as it moved is not known by it, so say where it may have come from. */
function cameFrom(found: Break, lost: Entry[]): string {
  const alike = lost.filter((e) => e.rule === found.rule && bare(e.name) === bare(found.name))
  const from = alike.find((e) => basename(e.file) === basename(found.file)) ?? alike[0]
  return from ? ` (moved from ${from.file}? bun scripts/checks/rules.ts --write-limits --moved <file>)` : ''
}

/* What fails: the new and the larger. */
export function problemsOf(comparison: Pick<Comparison, 'added' | 'raised' | 'lost'>): string[] {
  return [...comparison.added.map((found) => complaint(found) + cameFrom(found, comparison.lost)), ...comparison.raised.map(({ found, entry }) => complaint(found, entry.value))]
}

/* What passes and is said: folders that grew, and lines of the list the code has moved on from. `land` commits a list without the latter. */
export function warningsOf(comparison: Comparison): string[] {
  const grown = comparison.grown.map(({ found, entry }) => `warning: ${complaint(found, entry.value)} (let by until the folder move)`)
  const loose = [...comparison.gone, ...comparison.moved.map((p) => p.entry), ...comparison.held.filter((p) => p.found.value < p.entry.value).map((p) => p.entry)]
  const hint = loose.length === 0 ? [] : [`warning: ${loose.length} lines of the list are looser than the code (first: ${keyOf(loose[0])}): bun scripts/checks/rules.ts --write-limits`]
  return [...grown, ...hint]
}

/* The list as it should be written, and what may not go in: the new or larger, unless `acceptNew`, or a counted rule whose total does not grow (the code only changed files). A grown folder keeps its number. */
export function rewrite(comparison: Comparison, entries: Entry[], acceptNew: boolean): { entries: Entry[]; refused: Break[] } {
  const entryOf = ({ rule, file, name, value, print }: Break): Entry => ({ rule, file, name, value, print })
  const kept = [...[...comparison.held, ...comparison.moved].map((p) => entryOf(p.found)), ...comparison.grown.map((p) => ({ ...entryOf(p.found), value: p.entry.value }))]
  const larger = [...comparison.added, ...comparison.raised.map((p) => p.found)]
  const total = (list: { rule: RuleId; value: number }[], rule: RuleId): number => list.reduce((sum, e) => (e.rule === rule ? sum + e.value : sum), 0)
  const now = [...kept, ...larger]
  const allowed = (found: Break): boolean => acceptNew || ((RULES[found.rule] as Rule).counted === true && total(now, found.rule) <= total(entries, found.rule))
  const refused = larger.filter((found) => !allowed(found))
  return { entries: [...kept, ...larger.filter(allowed).map(entryOf)], refused }
}
