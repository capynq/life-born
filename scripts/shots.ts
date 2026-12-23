import { execFileSync, spawn, type ChildProcess } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { writeGif, type FilmFrames } from './shots/gif'
import { layoutSheet, sheetHtml, type SheetGroup } from './shots/layout'
import { clearOutputs, gifFile } from './shots/outputs'
import { expand, parsePlan, waitMsOf, type Cell, type Shot } from './shots/plan'
import { anyPicture, exitCodeOf, failuresOf, turnError, type SideResults } from './shots/report'
import { cleanUp, freeze, onCleanUp, REPO, scratchDir, startVite } from './shots/servers'
import { BETWEEN_TURNS_MS, LOCK_DEFAULT, LOCK_WAIT_MS, SHEET_FILE, TRIES, USAGE } from './shots/shots.constants'
import type { Job, Result } from './shots/turn'

/* In-game pictures from a plan, before beside after. See .claude/skills/shots/SKILL.md. */

interface Args {
  plan: string
  out: string
  before: string | null
}

interface Side extends SideResults {
  suffix: string
  tree: string
  results: Map<number, Result>
}

function readArgs(argv: readonly string[]): Args {
  const rest: string[] = []
  const named = new Map<string, string>()
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--out' || argv[i] === '--before') {
      named.set(argv[i], argv[++i] ?? '')
    } else {
      rest.push(argv[i])
    }
  }
  const out = named.get('--out')
  if (rest.length !== 1 || rest[0].startsWith('-') || !out || named.get('--before') === '') {
    throw new Error(`usage: ${USAGE}`)
  }
  return { plan: resolve(rest[0]), out: resolve(out), before: named.get('--before') ?? null }
}

const lock = process.env.SHOTS_LOCK ? resolve(process.env.SHOTS_LOCK) : join(REPO, LOCK_DEFAULT)
let lockWaitMs = LOCK_WAIT_MS
let turnChild: ChildProcess | null = null
let stopping = false

async function stop(): Promise<void> {
  if (stopping) {
    return
  }
  stopping = true
  const child = turnChild
  if (child !== null && child.exitCode === null) {
    const gone = new Promise((done) => child.once('exit', done))
    child.kill('SIGTERM')
    await Promise.race([gone, new Promise((done) => setTimeout(done, 8000))])
  }
  await cleanUp()
  console.log('stopped')
  process.exit(130)
}

async function runTurn(job: Job, dir: string): Promise<number> {
  if (stopping) {
    return new Promise(() => undefined)
  }
  const file = join(dir, 'job.json')
  const why = `${file}.why`
  writeFileSync(file, JSON.stringify(job))
  rmSync(why, { force: true })
  const child = spawn(process.execPath, [fileURLToPath(new URL('./shots/turn.ts', import.meta.url)), file], { cwd: REPO, stdio: 'inherit' })
  turnChild = child
  const forget = onCleanUp(() => {
    if (child.exitCode === null) {
      child.kill('SIGTERM')
    }
  })
  const code = await new Promise<number>((done) => child.once('exit', (c) => done(c ?? 1)))
  await forget()
  turnChild = null
  const fatal = turnError(code, existsSync(why) ? readFileSync(why, 'utf8') : '')
  if (fatal !== null) {
    throw new Error(fatal)
  }
  return code
}

/* Turns until every cell is shot or has failed TRIES times. */
async function shootSide(side: Side, shots: Shot[], cells: Cell[], outDir: string): Promise<void> {
  const server = await startVite(side.tree)
  console.log(`${side.name}: ${server.url} serves ${side.tree}`)
  const dir = scratchDir('job')
  const results = join(dir, 'results.json')
  const tries = new Array<number>(cells.length).fill(0)
  let todo = cells.map((_, i) => i)
  while (todo.length > 0) {
    rmSync(results, { force: true })
    await runTurn({ kind: 'shoot', lock, lockWaitMs, url: server.url, shots, cells, todo, outDir, suffix: side.suffix, results }, dir)
    const got: Result[] = existsSync(results) ? JSON.parse(readFileSync(results, 'utf8')) : []
    if (got.length === 0) {
      got.push({ cell: todo[0], ok: false, zoom: null, files: [], seconds: [], error: 'the browser turn ended without it', notes: [] })
    }
    for (const result of got) {
      tries[result.cell]++
      if (result.ok || tries[result.cell] >= TRIES) {
        side.results.set(result.cell, result)
      }
    }
    todo = todo.filter((i) => !side.results.has(i))
    if (todo.length > 0) {
      await new Promise((done) => setTimeout(done, BETWEEN_TURNS_MS))
    }
  }
  await server.stop()
}

/* A film's frames on one side, in order; only the frames that were shot. */
function filmOf(side: Side, cells: Cell[], shot: number): FilmFrames {
  const out: FilmFrames = { files: [], seconds: [] }
  cells.forEach((cell, i) => {
    const result = side.results.get(i)
    if (cell.shot === shot && result?.ok) {
      out.files.push(...result.files)
      out.seconds.push(...result.seconds)
    }
  })
  return out
}

function sheetGroups(sides: Side[], shots: Shot[], cells: Cell[]): SheetGroup[] {
  const after = sides[sides.length - 1]
  const pair = sides.length === 2 ? '   before | after' : ''
  return shots.map((shot, i) => {
    const aspect = shot.crop === null ? shot.window[1] / shot.window[0] : shot.crop[3] / shot.crop[2]
    if (shot.film !== null) {
      const films = sides.map((side) => filmOf(side, cells, i))
      const length = Math.max(...films.map((film) => film.files.length))
      const picks = [...new Set([0, Math.floor((length - 1) / 2), length - 1])].filter((k) => k >= 0)
      const items = picks.map((k) => ({ label: `${shot.name}  frame ${k + 1} of ${length}${pair}`, pictures: films.map((film) => film.files[k] ?? null) }))
      return { aspect, items: items.length > 0 ? items : [{ label: `${shot.name}  no frames`, pictures: sides.map(() => null) }] }
    }
    const items = cells.flatMap((cell, index) => {
      if (cell.shot !== i) {
        return []
      }
      const zoom = after.results.get(index)?.zoom
      const asked = cell.span.from === cell.span.to ? `${cell.span.from}` : `${cell.span.from}..${cell.span.to}`
      const label = `${shot.name}  ${asked}${zoom === null || zoom === undefined ? '' : ` = ${zoom.toPrecision(3)}`}${pair}`
      return [{ label, pictures: sides.map((side) => (side.results.get(index)?.ok ? side.results.get(index)!.files[0] : null)) }]
    })
    return { aspect, items }
  })
}

async function writeSheet(sides: Side[], shots: Shot[], cells: Cell[], out: string): Promise<string | null> {
  const layout = layoutSheet(sheetGroups(sides, shots, cells))
  const dir = scratchDir('sheet')
  const html = join(dir, 'sheet.html')
  const png = join(out, SHEET_FILE)
  writeFileSync(html, sheetHtml(layout, (file) => pathToFileURL(file).href))
  await runTurn({ kind: 'sheet', lock, lockWaitMs, html, png, width: layout.width, height: layout.height }, dir)
  if (!existsSync(png)) {
    return null
  }
  console.log(`sheet ${layout.width}x${layout.height}: ${png}`)
  return png
}

function writeGifs(sides: Side[], shots: Shot[], cells: Cell[], out: string): string[] {
  const failed: string[] = []
  shots.forEach((shot, i) => {
    if (shot.film === null) {
      return
    }
    const films = sides.map((side) => filmOf(side, cells, i))
    const after = films[films.length - 1]
    if (after.files.length < 2) {
      failed.push(`${shot.name}.gif: only ${after.files.length} frames`)
      return
    }
    const before = films.length === 2 && films[0].files.length === after.files.length ? films[0] : null
    if (films.length === 2 && before === null) {
      console.log(`  note: ${shot.name}.gif shows after only: before has ${films[0].files.length} of ${after.files.length} frames`)
    }
    const target = join(out, gifFile(shot))
    const size = writeGif(target, after, before, shot.crop?.[2] ?? shot.window[0])
    if (size === null) {
      failed.push(`${shot.name}.gif: it does not fit under the size limit`)
    } else {
      console.log(`gif ${(size / 1048576).toFixed(1)} MB: ${target}`)
    }
  })
  return failed
}

async function main(): Promise<number> {
  const args = readArgs(process.argv.slice(2))
  const shots = parsePlan(JSON.parse(readFileSync(args.plan, 'utf8')), dirname(args.plan))
  lockWaitMs = waitMsOf(process.env.SHOTS_WAIT_MS)
  const cells = expand(shots)
  mkdirSync(args.out, { recursive: true })
  clearOutputs(args.out, shots, cells)
  const missing = shots.filter((shot) => !existsSync(shot.save)).map((shot) => shot.save)
  if (missing.length > 0) {
    throw new Error(`no save file: ${[...new Set(missing)].join(', ')}`)
  }
  if (shots.some((shot) => shot.film !== null)) {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' })
  }
  const side = (name: string, suffix: string, spec: string | null): Side => ({ name, suffix, tree: freeze(spec), results: new Map() })
  const sides = [...(args.before === null ? [] : [side('before', '.before', args.before)]), side('after', '', null)]
  for (const each of sides) {
    await shootSide(each, shots, cells, args.out)
  }
  const failures = failuresOf(cells, sides)
  if (!anyPicture(sides)) {
    console.log('no sheet: not one picture was taken')
  } else {
    if ((await writeSheet(sides, shots, cells, args.out)) === null) {
      failures.push('sheet.png: the browser turn did not write it')
    }
    failures.push(...writeGifs(sides, shots, cells, args.out))
  }
  for (const line of failures) {
    console.log(`FAILED ${line}`)
  }
  console.log(failures.length === 0 ? `done: ${args.out}` : `${failures.length} failed; what was taken is in ${args.out}`)
  return exitCodeOf(failures)
}

for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
  process.on(signal, () => void stop())
}
let code = 1
try {
  code = await main()
} catch (error) {
  if (!stopping) {
    console.log(`FAILED ${(error as Error).message}`)
  }
}
if (stopping) {
  await new Promise(() => undefined)
}
await cleanUp()
process.exit(code)
