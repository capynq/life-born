import { writeFileSync } from 'node:fs'
import { chromium, type Page } from 'playwright-core'
import { Kind } from '../src/sim/bodies'
import { systemOfStar } from '../src/systems/seed'

type Hook = {
  frame(): { epoch: string } | null
  simTime(): number
  setSpeed(rate: number): number
  bodies(): { id: number; kind: number; sysId: number }[]
  selectBody(id: number, follow: boolean): boolean
  selectionState(): { star: number | null; following: boolean; planet: number | null }
  cameraState(): { flight: string | null; lock: boolean; mode: string; zoom: number; targetScreen: [number, number] | null; following: boolean; followKind: string | null }
  galaxies(): { uid: number; count: number; outlined: boolean; labelShown: boolean }[]
  selectGalaxy(uid?: number): string | null
}
type Win = Window & { __lifeborn: Hook }
type Facts = Record<string, unknown>
type Layers = { closeUp: boolean; following: boolean; selected: boolean; mode: string }

const SEED = 7
const TIMEOUT = 180_000
const SAVE_KEY = 'lifeborn.saves'

const argv = process.argv.slice(2)
const flag = (name: string): string => {
  const at = argv.indexOf(`--${name}`)
  const value = at < 0 ? undefined : argv[at + 1]
  if (value === undefined) {
    console.error('usage: bun scripts/trace.ts --url http://127.0.0.1:<port> --out <file.json>')
    process.exit(2)
  }
  return value
}
const base = flag('url').replace(/\/$/, '')
const outFile = flag('out')

const steps: { step: string; facts: Facts }[] = []
const record = (step: string, facts: Facts): void => {
  steps.push({ step, facts })
}

const frames = (page: Page, count = 2): Promise<void> =>
  page.evaluate(
    (left) =>
      new Promise<void>((resolve) => {
        const tick = (remaining: number): void => {
          if (remaining === 0) {
            resolve()
            return
          }
          requestAnimationFrame(() => tick(remaining - 1))
        }
        tick(left)
      }),
    count,
  )

const flightEnd = (page: Page): Promise<unknown> =>
  page.waitForFunction(() => (window as unknown as Win).__lifeborn.cameraState().flight === null, undefined, { timeout: TIMEOUT })

const settle = async (page: Page): Promise<void> => {
  await flightEnd(page)
  await frames(page)
}

const pillPaused = (page: Page): Promise<boolean> =>
  page.evaluate(() => {
    const pill = document.querySelector<HTMLElement>('.speed-pill')
    return pill !== null && !pill.hidden
  })

const waitPaused = (page: Page, paused: boolean): Promise<unknown> =>
  page.waitForFunction(
    (want) => {
      const pill = document.querySelector<HTMLElement>('.speed-pill')
      return pill !== null && pill.hidden !== want
    },
    paused,
    { timeout: TIMEOUT },
  )

const hudSnapshot = (page: Page): Promise<string> =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('.hud .line, .speed-pill, .controls .speed')].map((el) => `${el.hidden}:${el.hidden ? '' : (el.textContent ?? '').replace(/[\d.,]+/g, '#')}`).join('|'),
  )

const SETTLE_SAMPLES = 3
const SETTLE_TICK_MS = 250

const settleHud = async (page: Page): Promise<void> => {
  let last = ''
  let same = 0
  for (let tick = 0; tick < 200; tick++) {
    await page.waitForTimeout(SETTLE_TICK_MS)
    const now = await hudSnapshot(page)
    same = now === last ? same + 1 : 0
    if (same >= SETTLE_SAMPLES) return
    last = now
  }
  throw new Error('HUD did not settle')
}

const waitFocusPaused = (page: Page): Promise<unknown> =>
  page.waitForFunction(() => document.querySelector<HTMLElement>('.hud-focus')?.textContent?.trim() === 'Paused', undefined, { timeout: TIMEOUT })

const storyOpenOf = (page: Page): Promise<boolean> =>
  page.evaluate(() => {
    const panel = document.querySelector<HTMLElement>('.panel.codex')
    const body = document.querySelector<HTMLElement>('.codex-body[data-tab="story"]')
    return panel !== null && !panel.hidden && body !== null && !body.hidden
  })

const storyBadgeCleared = (page: Page): Promise<boolean> =>
  page.evaluate(() => {
    const toggle = document.querySelector<HTMLElement>('.codex-toggle')
    return toggle !== null && !toggle.classList.contains('has-new')
  })

const labelsOf = (page: Page, selector: string): Promise<string[]> =>
  page.evaluate((sel) => {
    const visible = [...document.querySelectorAll<HTMLElement>(sel)].filter((el) => !el.hidden)
    return visible.map((el) => {
      const words = (el.textContent ?? '').trim().split(/\s+/)
      const cut = words.findIndex((word) => /\d/.test(word))
      return (cut < 0 ? words : words.slice(0, cut)).join(' ')
    }).filter((label) => label !== '')
  }, selector)

const linesOf = (page: Page, selector: string): Promise<string[]> =>
  page.evaluate((sel) => [...document.querySelectorAll<HTMLElement>(sel)].filter((el) => !el.hidden).map((el) => (el.textContent ?? '').trim()), selector)

const panelOpen = (page: Page, selector: string): Promise<boolean> =>
  page.evaluate((sel) => {
    const el = document.querySelector<HTMLElement>(sel)
    return el !== null && el.isConnected && !el.hidden
  }, selector)

const layersOf = (page: Page): Promise<Layers> =>
  page.evaluate(() => {
    const hook = (window as unknown as Win).__lifeborn
    const sel = hook.selectionState()
    const cam = hook.cameraState()
    return { closeUp: cam.mode !== 'system', following: sel.following, selected: sel.star !== null || sel.planet !== null, mode: cam.mode }
  })

const layerClosed = (before: Layers, after: Layers): string => {
  if (before.closeUp && !after.closeUp) return 'close-up'
  if (before.following && !after.following) return 'following'
  if (before.selected && !after.selected) return 'selection'
  return 'none'
}

const kindOf = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const sel = (window as unknown as Win).__lifeborn.selectionState()
    if (sel.planet !== null) return 'planet'
    return sel.star !== null ? 'star' : 'none'
  })

const centredOnTarget = (page: Page): Promise<boolean> =>
  page.evaluate(() => {
    const target = (window as unknown as Win).__lifeborn.cameraState().targetScreen
    return target !== null && Math.abs(target[0] - innerWidth / 2) < 4 && Math.abs(target[1] - innerHeight / 2) < 4
  })

const crumbCount = (page: Page): Promise<number> =>
  page.evaluate(() => {
    const nav = document.querySelector<HTMLElement>('nav.breadcrumb')
    return nav === null || nav.hidden ? 0 : nav.querySelectorAll('.crumb').length
  })

const cardFirstLines = (page: Page): Promise<string[]> => linesOf(page, '.panel.card .line')

const cardRowKeys = async (page: Page): Promise<string[]> => labelsOf(page, '.panel.card .line')

const zoomBucket = (zoom: number): number => Number(zoom.toPrecision(2))

const fleshed = (text: string): string => text.replace(/\d[\d.,]*/g, '#')

const hasHabitable = (lines: string[]): boolean | null => {
  const planets = lines.find((line) => line.startsWith('PLANETS'))
  if (planets === undefined) return null
  const match = /([\d,.]+) HABITABLE/.exec(planets)
  return match !== null && Number(match[1].replace(/,/g, '')) > 0
}

const shownTexts = (page: Page, selector: string): Promise<string[]> =>
  page.evaluate(
    (sel) => [...document.querySelectorAll<HTMLElement>(sel)].filter((el) => el.getClientRects().length > 0).map((el) => (el.textContent ?? '').trim()),
    selector,
  )

const shownAny = (page: Page, selector: string): Promise<boolean> =>
  page.evaluate((sel) => [...document.querySelectorAll<HTMLElement>(sel)].some((el) => el.getClientRects().length > 0), selector)

const watchToasts = (): void => {
  const w = window as unknown as { __toastSeen: string[] }
  w.__toastSeen = []
  const attach = (): void => {
    const root = document.querySelector('.toasts')
    if (root === null) {
      setTimeout(attach, 50)
      return
    }
    new MutationObserver((batch) => {
      for (const change of batch) {
        for (const node of change.addedNodes) {
          if (node instanceof HTMLElement && node.classList.contains('toast')) w.__toastSeen.push(node.textContent ?? '')
        }
      }
    }).observe(root, { childList: true })
  }
  attach()
}

const GALAXY_PATTERNS: [RegExp, string][] = [
  [/^First disc galaxy/, 'first-disc'],
  [/^First galaxy merger/, 'first-merger'],
  [/^First quasar/, 'first-quasar'],
  [/^A galaxy forms/, 'galaxy-forms'],
  [/ disperses$/, 'galaxy-disperses'],
  [/bursting with new stars/, 'galaxy-bursts'],
  [/ becomes an? .*galaxy$/, 'galaxy-becomes'],
  [/absorbs a small group/, 'galaxy-absorbs'],
  [/core (awakens|quiets)$/, 'galaxy-core'],
  [/^The central black holes/, 'galaxy-merge'],
  [/ and .* merge$/, 'galaxy-merge'],
]

const categoryOf = (text: string): string => {
  const hit = GALAXY_PATTERNS.find(([pattern]) => pattern.test(text))
  if (hit !== undefined) return hit[1]
  if (/galax/i.test(text)) return 'galaxy-other'
  if (/star/i.test(text)) return 'star'
  if (/planet|world/i.test(text)) return 'planet'
  if (/Big Bang|Inflation|Space stops|Slowing/.test(text)) return 'cosmos'
  return 'other'
}

const isGalaxyKind = (kind: string): boolean => kind.startsWith('galaxy') || kind.startsWith('first-')

const labelOf = (text: string): string => text.split(/\s+/).find((word) => /^[A-Z]{2,}$/.test(word)) ?? 'TEXT'

const uniqueSorted = (values: string[]): string[] => [...new Set(values)].sort()

const browser = await chromium.launch({ channel: 'chrome', headless: true })
const pageErrors: string[] = []
const consoleErrors: string[] = []
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const page = await context.newPage()
  page.on('pageerror', (error) => pageErrors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text())
  })

  await page.goto(`${base}/?seed=${SEED}&resume=0&director=0`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean((window as unknown as Win).__lifeborn), undefined, { timeout: TIMEOUT })
  const pre = await page.evaluate(() => ({
    hint: document.querySelector('.hint-text')?.textContent?.trim() ?? null,
    dormant: document.querySelector('.controls')?.classList.contains('is-dormant') ?? null,
    toolbar: [...document.querySelectorAll<HTMLButtonElement>('.controls button')].map((button) => ({
      label: button.getAttribute('aria-label') ?? button.title,
      disabled: button.disabled,
    })),
  }))
  record('pre-bang', pre)

  await page.waitForFunction(() => (window as unknown as Win).__lifeborn.frame() !== null, undefined, { timeout: TIMEOUT })
  const epochBefore = await page.evaluate(() => (window as unknown as Win).__lifeborn.frame()?.epoch ?? null)
  const bangAt = Date.now()
  await page.keyboard.press('Space')
  await page.waitForFunction(() => (window as unknown as Win).__lifeborn.frame()?.epoch !== 'singularity', undefined, { timeout: TIMEOUT })
  const epochAfter = await page.evaluate(() => (window as unknown as Win).__lifeborn.frame()?.epoch ?? null)
  record('bang', { epochBefore, epochChanged: epochAfter !== epochBefore, leftSingularity: epochAfter !== 'singularity' })

  await page.waitForTimeout(Math.max(0, 500 - (Date.now() - bangAt)))
  await page.keyboard.press('Space')
  await settleHud(page)
  const pausedAt05 = await pillPaused(page)
  await page.waitForTimeout(Math.max(0, 3000 - (Date.now() - bangAt)))
  await page.keyboard.press('Space')
  await waitPaused(page, true)
  const pausedAt3 = await pillPaused(page)
  await page.keyboard.press('Space')
  await waitPaused(page, false)
  record('bang-space-lock', { pausedAfterSpaceAt0_5s: pausedAt05, pausedAfterSpaceAt3s: pausedAt3, pausedAfterSecondSpace: await pillPaused(page) })

  await page.evaluate(() => (window as unknown as Win).__lifeborn.setSpeed(16))
  await page.waitForFunction(() => (window as unknown as Win).__lifeborn.simTime() >= 120, undefined, { timeout: TIMEOUT })
  await page.keyboard.press('Space')
  await waitPaused(page, true)
  await waitFocusPaused(page)
  await settleHud(page)
  const hudLabels = await labelsOf(page, '.hud .line:not(.hud-focus)')
  const hudText = await linesOf(page, '.hud .line')
  const focus = await page.evaluate(() => (document.querySelector<HTMLElement>('.hud-focus')?.textContent ?? '').trim())
  record('run', {
    hudLabels,
    focus: focus === 'Paused' ? 'Paused' : 'fact',
    planetsHabitableGt0: hasHabitable(hudText),
    dockSpeed: await page.evaluate(() => document.querySelector('.controls .speed')?.textContent ?? null),
  })

  const bodies = await page.evaluate(() => (window as unknown as Win).__lifeborn.bodies())
  const star = bodies.find((body) => body.kind === Kind.Star && systemOfStar(SEED, body.sysId >= 0 ? body.sysId : body.id).planets.length > 0)
  if (star === undefined) throw new Error('no star with planets at the trace point')
  await page.evaluate((id) => (window as unknown as Win).__lifeborn.selectBody(id, false), star.id)
  await settle(page)
  record('select-star', {
    selectionKind: await kindOf(page),
    cardRowKeys: await cardRowKeys(page),
    following: (await layersOf(page)).following,
    targetCentred: await centredOnTarget(page),
  })

  await page.keyboard.press('n')
  await settle(page)
  const firstLines = await cardFirstLines(page)
  record('next-world', {
    selectionKind: await kindOf(page),
    habitableOrColdLine: firstLines.slice(0, 3).some((line) => line.includes('HABITABLE') || line.includes('COLD WORLD')),
    targetCentred: await centredOnTarget(page),
    crumbSegments: await crumbCount(page),
  })

  await page.keyboard.press('Enter')
  await settle(page)
  const dived = await page.evaluate(() => {
    const cam = (window as unknown as Win).__lifeborn.cameraState()
    return { lock: cam.lock, mode: cam.mode }
  })
  record('dive', { ...dived, crumbSegments: await crumbCount(page) })

  const escapes: Facts[] = []
  for (let press = 1; press <= 6; press++) {
    const before = await layersOf(page)
    if (!before.selected && !before.closeUp && !before.following) break
    await page.keyboard.press('Escape')
    await settle(page)
    const after = await layersOf(page)
    escapes.push({ press, closed: layerClosed(before, after), mode: after.mode, following: after.following, selected: after.selected })
    if (!after.selected) break
  }
  record('escape-stack', { presses: escapes, nothingSelected: !(await layersOf(page)).selected })

  await page.keyboard.press('0')
  await settle(page)
  const reset = await page.evaluate(() => {
    const hook = (window as unknown as Win).__lifeborn
    return { labelOnScreen: hook.galaxies().some((galaxy) => galaxy.labelShown), zoom: hook.cameraState().zoom }
  })
  record('reset-view', { labelOnScreen: reset.labelOnScreen, zoomBucket: zoomBucket(reset.zoom) })

  await page.keyboard.press('Space')
  await waitPaused(page, false)
  const runningBeforeHelp = !(await pillPaused(page))
  await page.keyboard.press('h')
  await frames(page)
  const helpOpen = await panelOpen(page, '.panel.help')
  const startHere = await page.evaluate(() => {
    const node = document.querySelector<HTMLElement>('.help-start')
    return node !== null && node.getClientRects().length > 0
  })
  await settleHud(page)
  const pausedInHelp = await pillPaused(page)
  await page.keyboard.press('Escape')
  await settleHud(page)
  record('panels-help', { runningBeforeHelp, helpOpen, startHereVisible: startHere, pausedInHelp, closedByEscape: !(await panelOpen(page, '.panel.help')), resumedAfterEscape: !(await pillPaused(page)) })

  await page.keyboard.press('t')
  await frames(page)
  record('panels-calendar', { calendarOpen: await panelOpen(page, '.panel.calendar') })

  await page.keyboard.press(',')
  await frames(page)
  record('panels-settings', { settingsOpen: await panelOpen(page, '.panel.settings'), calendarClosed: !(await panelOpen(page, '.panel.calendar')) })
  await page.keyboard.press('Escape')
  await frames(page)
  const anyOpen = async (): Promise<boolean> =>
    (await panelOpen(page, '.panel.help')) || (await panelOpen(page, '.panel.calendar')) || (await panelOpen(page, '.panel.feed')) || (await panelOpen(page, '.panel.settings'))
  record('panels-escape', { allClosed: !(await anyOpen()) })

  await page.keyboard.press('l')
  await frames(page)
  record('panels-log', { storyOpen: await storyOpenOf(page), badgeCleared: await storyBadgeCleared(page) })
  await page.keyboard.press('l')
  await frames(page)
  record('panels-log-close', { storyOpen: await storyOpenOf(page) })

  const savedBefore = await page.evaluate((key) => localStorage.getItem(key), SAVE_KEY)
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')))
  await page.waitForFunction(
    (prev) => localStorage.getItem('lifeborn.saves') !== prev,
    savedBefore,
    { timeout: TIMEOUT },
  )
  record('save', { saved: true })

  await page.goto(`${base}/?seed=${SEED}&director=0`, { waitUntil: 'load' })
  await page.waitForSelector('.welcome-panel', { timeout: TIMEOUT })
  const welcome = await page.evaluate(() => ({
    heading: document.querySelector('.welcome-panel .title')?.textContent ?? '',
    lines: [...document.querySelectorAll('.welcome-panel .welcome-line')].map((line) => line.textContent ?? ''),
    primary: document.querySelector('.welcome-primary')?.textContent ?? '',
  }))
  record('resume-welcome', { shown: true, heading: fleshed(welcome.heading), lines: welcome.lines.map(fleshed), primary: welcome.primary })

  await page.click('.welcome-primary')
  await page.waitForFunction(
    () => !document.querySelector('.welcome') && (window as unknown as Win).__lifeborn.frame() !== null,
    undefined,
    { timeout: TIMEOUT },
  )
  await settle(page)
  await settleHud(page)
  record('resume-continue', {
    selectionKind: await kindOf(page),
    paused: await pillPaused(page),
    dockSpeed: await page.evaluate(() => document.querySelector('.controls .speed')?.textContent ?? null),
  })

  record('errors', { pageErrors, consoleErrors })

  const errorMarks = { page: pageErrors.length, console: consoleErrors.length }
  await page.goto(`${base}/?seed=${SEED}&resume=0&director=0`, { waitUntil: 'load' })
  await page.waitForFunction(() => Boolean((window as unknown as Win).__lifeborn), undefined, { timeout: TIMEOUT })
  await page.evaluate(watchToasts)
  await page.waitForFunction(() => (window as unknown as Win).__lifeborn.frame() !== null, undefined, { timeout: TIMEOUT })
  await page.keyboard.press('Space')
  await page.waitForFunction(() => (window as unknown as Win).__lifeborn.frame()?.epoch !== 'singularity', undefined, { timeout: TIMEOUT })
  if (await pillPaused(page)) {
    await page.keyboard.press('Space')
    await waitPaused(page, false)
  }
  await page.evaluate(() => (window as unknown as Win).__lifeborn.setSpeed(32))
  await page.waitForFunction(() => (window as unknown as Win).__lifeborn.simTime() >= 900, undefined, { timeout: TIMEOUT })
  await page.keyboard.press('Space')
  await waitPaused(page, true)
  await frames(page, 4)

  const galaxyCount = await page.evaluate(() => (window as unknown as Win).__lifeborn.galaxies().length)
  record('galaxies-exist', { atLeastOne: galaxyCount >= 1 })

  await page.keyboard.press('l')
  await frames(page, 4)
  const storyKinds = uniqueSorted((await shownTexts(page, '.panel.codex .codex-body[data-tab="story"] .feed-text')).map(categoryOf))
  record('galaxy-feed', { storyOpen: await storyOpenOf(page), galaxyRowPresent: storyKinds.some(isGalaxyKind), kinds: storyKinds })
  await page.keyboard.press('l')
  await frames(page)

  const chosen = await page.evaluate(() => {
    const hook = (window as unknown as Win).__lifeborn
    const largest = hook.galaxies().reduce((best, row) => (row.count > best.count ? row : best))
    hook.selectGalaxy(largest.uid)
    return largest.uid
  })
  await settle(page)
  const row = await page.evaluate((uid) => (window as unknown as Win).__lifeborn.galaxies().find((g) => g.uid === uid) ?? null, chosen)
  record('galaxy-outline', { selectedRowFound: row !== null, outlined: row?.outlined ?? null, labelShown: row?.labelShown ?? null })

  const cardLabels = uniqueSorted((await shownTexts(page, '.panel.card .line:not(.card-history-row)')).map(labelOf))
  record('galaxy-card', { cardOpen: await shownAny(page, '.panel.card'), labels: cardLabels })

  const historyRows = await shownTexts(page, '.panel.card .card-history-row')
  record('galaxy-chronicle', { historyNonEmpty: historyRows.length > 0 })

  await page.keyboard.press('f')
  await settle(page)
  const followed = await page.evaluate(() => {
    const cam = (window as unknown as Win).__lifeborn.cameraState()
    return { following: cam.following, followKind: cam.followKind }
  })
  record('galaxy-follow', { following: followed.following === true, followKind: followed.followKind })

  const toastTexts = await page.evaluate(() => (window as unknown as { __toastSeen: string[] }).__toastSeen)
  const toastKinds = uniqueSorted(toastTexts.map(categoryOf))
  record('galaxy-toasts', { galaxyFirstToast: toastKinds.some((kind) => kind.startsWith('first-')), kinds: toastKinds })

  for (let press = 1; press <= 4 && (await shownAny(page, '.panel.card')); press++) {
    await page.keyboard.press('Escape')
    await settle(page)
  }
  record('galaxy-deselect', { selectionNull: !(await shownAny(page, '.panel.card')) })

  record('errors-galaxy', { pageErrors: pageErrors.slice(errorMarks.page), consoleErrors: consoleErrors.slice(errorMarks.console) })
} finally {
  await browser.close()
}

writeFileSync(outFile, `${JSON.stringify({ seed: SEED, steps }, null, 2)}\n`)
console.log(`wrote ${outFile} (${steps.length} steps)`)
