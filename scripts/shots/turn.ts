import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium, type Browser } from 'playwright-core'
import { aim, reset, run, setZoom, settle, waitWorld, type Aim } from './aim'
import { liveFilm, picture } from './capture'
import { takeLock, type Held } from './lock'
import { draftOf, framesDir, keepDrafts, stillFile } from './outputs'
import { boot, type Booted } from './page'
import { seeEnded } from './procs'
import { pageKey, type Cell, type Shot } from './plan'
import { EXIT_NO_BROWSER, EXIT_NO_LOCK, RELOAD_TRIES, SETTLE_MS, TURN_HARD_MS, TURN_SOFT_MS } from './shots.constants'

/* One browser turn, run as its own process (under bun a second Chrome launch in one process can hang for good): take the lock, shoot what fits, give it back. */
export type Job = {
  lock: string
  lockWaitMs: number
} & (
  | { kind: 'shoot'; url: string; shots: Shot[]; cells: Cell[]; todo: number[]; outDir: string; suffix: string; results: string }
  | { kind: 'sheet'; html: string; png: string; width: number; height: number }
)

export interface Result {
  cell: number
  ok: boolean
  zoom: number | null
  files: string[]
  seconds: number[]
  error: string | null
  notes: string[]
}

interface Stage {
  booted: Booted
  key: string
  shot: number | null
  stand: Aim | null
}

/* A page whose clock ran is not the saved universe any more, so such a shot gets its own. */
const stageKey = (shot: Shot): string => (shot.clock === 'paused' ? pageKey(shot) : `${pageKey(shot)}#${shot.name}`)

/* A page that would not load fails every shot on it at once, with the one reason. */
class NoPage extends Error {}

async function stageFor(browser: Browser, job: Job & { kind: 'shoot' }, stage: Stage | null, cell: Cell): Promise<Stage> {
  const shot = job.shots[cell.shot]
  let next = stage
  if (next === null || next.key !== stageKey(shot)) {
    await next?.booted.context.close()
    const booted = await boot(browser, job.url, shot).catch((error: Error) => {
      throw new NoPage(error.message.split('\n')[0])
    })
    next = { booted, key: stageKey(shot), shot: null, stand: null }
  }
  if (next.shot !== cell.shot) {
    const { booted } = next
    await reset(booted, next.stand)
    next.stand = await aim(booted, shot)
    next.shot = cell.shot
    if (shot.wait !== null) {
      await waitWorld(booted.page, shot.clock as number, shot.wait)
    }
  }
  return next
}

/* Pictures are written as drafts, noted in `drafted`; the caller names the accepted ones. */
async function shoot(job: Job & { kind: 'shoot' }, stage: Stage, cell: Cell, index: number, drafted: Set<string>): Promise<Result> {
  const shot = job.shots[cell.shot]
  const { page } = stage.booted
  const stand = stage.stand!
  const result: Result = { cell: index, ok: true, zoom: null, files: [], seconds: [], error: null, notes: [] }
  const draft = (file: string): string => {
    drafted.add(file)
    mkdirSync(dirname(file), { recursive: true })
    return draftOf(file)
  }
  const frameName = (k: number): string => join(job.outDir, framesDir(cell, job.suffix), `${String(k).padStart(4, '0')}.png`)
  if (cell.film === 'live') {
    const film = await liveFilm(page, shot, cell, stand, (k) => draft(frameName(k)))
    result.files = film.files.map((_, k) => frameName(k))
    result.seconds = film.seconds
    return result
  }
  const { zoom, wanted } = await setZoom(page, stand, cell.span)
  result.zoom = zoom
  if (Math.abs(zoom - wanted) > wanted * 0.001) {
    result.notes.push(`zoom ${wanted.toPrecision(3)} is past the limit, shot at ${zoom.toPrecision(3)}`)
  }
  const running = shot.clock !== 'paused' && shot.wait === null
  if (running) {
    await run(page, shot.clock as number)
  }
  const between = cell.film === 'frame' && cell.k > 0
  if (!(await settle(page, shot.settle ?? (between ? 60 : SETTLE_MS)))) {
    result.notes.push('pictures were still baking')
  }
  const file = cell.film === 'frame' ? frameName(cell.k) : join(job.outDir, stillFile(cell, job.suffix))
  await picture(page, shot, draft(file), !between)
  result.files = [file]
  result.seconds = cell.film === 'frame' ? [1 / shot.film!.fps] : []
  return result
}

/* `stopped` says a signal or the watchdog is closing the browser: what fails from then on is not a failure of the shot. */
async function shootAll(browser: Browser, job: Job & { kind: 'shoot' }, began: number, stopped: () => boolean): Promise<void> {
  const results: Result[] = []
  const dead = new Map<string, string>()
  let stage: Stage | null = null
  for (const index of job.todo) {
    const cell = job.cells[index]
    const shot = job.shots[cell.shot]
    const spent = Date.now() - began
    const long = cell.film === 'live' || shot.wait !== null
    if (stopped() || (results.length > 0 && spent > (long ? TURN_SOFT_MS / 3 : TURN_SOFT_MS))) {
      break
    }
    const failed = (error: string): Result => ({ cell: index, ok: false, zoom: null, files: [], seconds: [], error, notes: [] })
    let result: Result = failed(dead.get(stageKey(shot)) ?? 'the page kept reloading')
    const drafted = new Set<string>()
    for (let attempt = 1; attempt <= RELOAD_TRIES && !dead.has(stageKey(shot)); attempt++) {
      try {
        stage = await stageFor(browser, job, stage, cell)
        stage.booted.errors.splice(0)
        const got = await shoot(job, stage, cell, index, drafted)
        if (stage.booted.disturbed() === 0) {
          const errors = stage.booted.errors.splice(0)
          result = errors.length === 0 ? got : failed(`page error: ${errors.join('; ')}`)
          break
        }
      } catch (error) {
        if (stopped()) {
          return
        }
        if (error instanceof NoPage) {
          dead.set(stageKey(shot), error.message)
          result = failed(error.message)
          stage = null
          break
        }
        if ((stage?.booted.disturbed() ?? 0) === 0) {
          const errors = stage?.booted.errors.splice(0) ?? []
          result = failed([(error as Error).message.split('\n')[0], ...errors].join('; '))
          await stage?.booted.context.close()
          stage = null
          break
        }
      }
      console.log(`  ${cell.file}: the page reloaded; shooting again`)
      await stage?.booted.context.close()
      stage = null
    }
    keepDrafts(result.ok ? result.files : [], drafted)
    results.push(result)
    writeFileSync(job.results, JSON.stringify(results))
    const label = `${cell.file}${job.suffix}${cell.film === 'frame' ? ` frame ${cell.k}` : ''}`
    if (!result.ok) {
      console.log(`  FAILED ${label}: ${result.error}`)
    } else if (cell.film !== 'frame' || cell.k % 10 === 0) {
      console.log(`  ${label}${result.zoom === null ? '' : ` zoom ${result.zoom.toPrecision(3)}`}${result.notes.map((n) => ` (${n})`).join('')}`)
    }
  }
}

async function sheet(browser: Browser, job: Job & { kind: 'sheet' }): Promise<void> {
  const context = await browser.newContext({ viewport: { width: job.width, height: job.height }, deviceScaleFactor: 1 })
  const page = await context.newPage()
  await page.goto(pathToFileURL(job.html).href, { waitUntil: 'load', timeout: 60000 })
  await page.screenshot({ path: job.png })
}

async function chromePid(browser: Browser): Promise<number | null> {
  const session = await browser.newBrowserCDPSession()
  const { processInfo } = await session.send('SystemInfo.getProcessInfo')
  await session.detach()
  return processInfo.find((p) => p.type === 'browser')?.id ?? null
}

function launch(): Promise<Browser> {
  const executable = process.env.CHROME_PATH
  return chromium.launch({ ...(executable === undefined ? { channel: 'chrome' } : { executablePath: executable }), headless: true, timeout: 30000, args: ['--force-device-scale-factor=1'], handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false })
}

/* `why` is the file that says why no browser started. */
async function main(job: Job, why: string): Promise<number> {
  let code = 0
  let held: Held | null = null
  let launching: Promise<Browser> | null = null
  let pid: number | null = null
  let closing: Promise<void> | null = null
  /* Closes our Chrome, sees its process end and gives the lock back, once however it is reached. */
  const close = (): Promise<void> =>
    (closing ??= (async () => {
      const browser = await launching?.catch(() => null)
      await Promise.race([browser?.close().catch(() => undefined), new Promise((done) => setTimeout(done, 5000))])
      if (pid !== null) {
        await seeEnded(pid, 'chrome')
      }
      if (held !== null) {
        held.free()
        console.log('  browser lock freed')
      }
    })())
  const leave = async (code: number): Promise<void> => {
    await close()
    process.exit(code)
  }
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
    process.on(signal, () => void leave(130))
  }
  held = await takeLock(job.lock, job.lockWaitMs)
  if (held === null) {
    console.log(`could not get the browser lock ${job.lock} in ${Math.round(job.lockWaitMs / 1000)} s`)
    process.exit(EXIT_NO_LOCK)
  }
  const began = Date.now()
  const watchdog = setTimeout(() => {
    console.log('  the turn ran out of time')
    void leave(2)
  }, TURN_HARD_MS)
  try {
    launching = launch().then(async (started) => {
      pid = await chromePid(started)
      return started
    })
    const browser = await launching.catch((error: Error) => {
      if (closing !== null) {
        throw error
      }
      writeFileSync(why, error.message.split('\n')[0])
      code = EXIT_NO_BROWSER
      return null
    })
    if (browser !== null) {
      console.log(`  chrome ${pid} started`)
      await (job.kind === 'sheet' ? sheet(browser, job) : shootAll(browser, job, began, () => closing !== null))
    }
  } catch (error) {
    if (closing === null) {
      throw error
    }
  } finally {
    clearTimeout(watchdog)
    await close()
    console.log(`  browser turn ${Math.round((Date.now() - began) / 1000)} s`)
  }
  return code
}

if (import.meta.main) {
  process.exit(await main(JSON.parse(readFileSync(process.argv[2], 'utf8')) as Job, `${process.argv[2]}.why`))
}
