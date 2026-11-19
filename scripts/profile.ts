import { chromium } from 'playwright-core'
import { ACCRETION, BINARY, COOLING, DUST_CAP, GAME_SIM, GRAVITY, HALOS, PLANET_SYSTEMS, SMBH, STAR_GROWTH, STELLAR, WORLD } from '../src/config'
import { formatCheckpointLine, formatProfile, runProfile } from '../src/bench/profileRun'
import { applyMatterEnv } from './matterEnv'

function numberEnv(name: string): number | undefined {
  const raw = process.env[name]
  if (raw === undefined || raw.trim() === '') {
    return undefined
  }
  const value = Number(raw)
  if (!Number.isFinite(value)) {
    throw new Error(`${name} must be a finite number, got ${raw}`)
  }
  return value
}

function override(name: string, target: object, key: string): void {
  const value = numberEnv(name)
  if (value !== undefined) {
    Object.assign(target, { [key]: value })
  }
}

const args = process.argv.slice(2)
const useBun = args.includes('--bun')
const positional = args.filter((arg) => !arg.startsWith('--'))
const seed = Number(positional[0] ?? 2)
const duration = Number(positional[1] ?? 600)
const DONE_TITLE = 'profile-done'
const FAILED_TITLE = 'profile-failed'
const WAIT_MS = 15 * 60 * 1000

if (process.env.BLOCK === '1') {
  Object.assign(GRAVITY, {
    blockSteps: true,
    eta: Number(process.env.ETA ?? GRAVITY.eta),
    maxRung: Number(process.env.MAXR ?? GRAVITY.maxRung),
    speedEta: Number(process.env.SPEED_ETA ?? GRAVITY.speedEta),
  })
}
if (process.env.PLANET_SYSTEMS === '0') {
  Object.assign(PLANET_SYSTEMS, { enabled: false })
}
if (process.env.BINARIES === '1' || process.env.BINARIES === '0') {
  Object.assign(BINARY, { enabled: process.env.BINARIES === '1' })
}
override('PROTOSTAR_AGE', STAR_GROWTH, 'protostarAge')
if (process.env.KEEP_BIRTH === '1' || process.env.KEEP_BIRTH === '0') {
  Object.assign(STAR_GROWTH, { keepBirthMass: process.env.KEEP_BIRTH === '1' })
}
if (process.env.ENVELOPE_ESCAPES === '1' || process.env.ENVELOPE_ESCAPES === '0') {
  Object.assign(STELLAR, { envelopeEscapes: process.env.ENVELOPE_ESCAPES === '1' })
}
if (process.env.COMPACT_ACCRETES === '0') {
  Object.assign(STAR_GROWTH, { compactAccretes: false })
}
if (process.env.HALOS === '1') {
  Object.assign(HALOS, { enabled: true })
}
if (process.env.SMBH === '1' || process.env.SMBH === '0') {
  Object.assign(SMBH, { enabled: process.env.SMBH === '1' })
}
if (process.env.SMBH_RULE !== undefined) {
  if (process.env.SMBH_RULE !== 'vent' && process.env.SMBH_RULE !== 'decline' && process.env.SMBH_RULE !== 'feedback') {
    throw new Error(`SMBH_RULE must be vent, decline or feedback, got ${process.env.SMBH_RULE}`)
  }
  Object.assign(SMBH, { fullRule: process.env.SMBH_RULE })
}
if (useBun) {
  override('STAR_STICK', ACCRETION, 'starStick')
  override('COOL_HZ', COOLING, 'rateHz')
  override('THETA', GAME_SIM, 'theta')
  override('WORLD_SCALE', WORLD, 'scale')
  override('VOID_CONTRAST', WORLD, 'voidContrast')
  override('CAP_GROWTH', DUST_CAP, 'growth')
  applyMatterEnv()
  const run = runProfile({
    seed,
    duration,
    runtime: `bun ${Bun.version}`,
    checkpointS: numberEnv('CHECKPOINT'),
    stopMeanMs: numberEnv('STOP_MS'),
    threads: numberEnv('THREADS'),
    wallLimitS: numberEnv('WALL_S'),
    onCheckpoint: (cp) => console.log(formatCheckpointLine(cp)),
  })
  console.log(formatProfile(run))
  console.log(`gravity threads=${run.gravityThreads} pooled evaluations=${run.pooledEvaluations}`)
} else {
  const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  const query = new URLSearchParams({ lab: 'profile', seed: String(seed), duration: String(duration), world: String(WORLD.scale), voids: String(WORLD.voidContrast) })
  const url = `http://localhost:5173/?${query.toString()}`
  const browser = await chromium.launch({ executablePath: CHROME, headless: true })
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })).newPage()
  const problems: string[] = []
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(`[${m.type()}] ${m.text()}`) })
  page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message}`))

  await page.goto(url, { waitUntil: 'load' })
  await page.waitForFunction(
    ([done, failed]) => document.title === done || document.title === failed,
    [DONE_TITLE, FAILED_TITLE],
    { timeout: WAIT_MS, polling: 1000 },
  )
  const title = await page.title()
  const table = await page.evaluate(() => document.querySelector('#bench')?.textContent ?? '')
  console.log(table)
  console.log(`title: ${title}`)
  console.log('console problems:', problems.length ? `\n${problems.join('\n')}` : 'none')
  await browser.close()
  if (title !== DONE_TITLE) {
    process.exitCode = 1
  }
}
