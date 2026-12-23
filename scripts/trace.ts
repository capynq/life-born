import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { Kind } from '../src/sim/bodies'
import { systemOfStar } from '../src/systems/seed'
import { TIMEOUT, focusRadius, frames, settle, pillPaused, waitPaused, settleHud, waitFocusPaused, storyOpenOf, storyBadgeCleared, labelsOf, linesOf, panelOpen, layersOf, layerClosed, kindOf, centredOnTarget, crumbCount, cardFirstLines, cardRowKeys, zoomBucket, fleshed, hasHabitable, shownTexts, shownAny, watchToasts, pickLargest, categoryOf, isGalaxyKind, labelOf, uniqueSorted, pressUntilPaused, type Win, type Facts } from './traceLib'

const SAVE_KEY = 'lifeborn.saves'

const argv = process.argv.slice(2)
const flag = (name: string): string => {
  const at = argv.indexOf(`--${name}`)
  const value = at < 0 ? undefined : argv[at + 1]
  if (value === undefined) {
    console.error('usage: bun scripts/trace.ts --url http://127.0.0.1:<port> --out <file.json> [--seed <n>] [--years <yr/s>]')
    process.exit(2)
  }
  return value
}
const seedAt = argv.indexOf('--seed')
const SEED = seedAt < 0 ? 7 : Number(argv[seedAt + 1])
const base = flag('url').replace(/\/$/, '')
const outFile = flag('out')
const yearsAt = argv.indexOf('--years')
const years = yearsAt < 0 ? null : Number(argv[yearsAt + 1])

const steps: { step: string; facts: Facts }[] = []
const record = (step: string, facts: Facts): void => {
  steps.push({ step, facts })
}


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
  await page.keyboard.press('Space')
  await page.waitForFunction(() => (window as unknown as Win).__lifeborn.frame()?.epoch !== 'singularity', undefined, { timeout: TIMEOUT })
  const epochAfter = await page.evaluate(() => (window as unknown as Win).__lifeborn.frame()?.epoch ?? null)
  record('bang', { epochBefore, epochChanged: epochAfter !== epochBefore, leftSingularity: epochAfter !== 'singularity' })

  await frames(page)
  await page.keyboard.press('Space')
  await settleHud(page)
  const pausedInLock = await pillPaused(page)
  await pressUntilPaused(page)
  const pausedAfterLock = await pillPaused(page)
  await page.keyboard.press('Space')
  await waitPaused(page, false)
  record('bang-space-lock', { pausedAfterSpaceRightAfterBang: pausedInLock, pausedAfterSpaceOnceUnlocked: pausedAfterLock, pausedAfterSecondSpace: await pillPaused(page) })

  await page.evaluate(() => (window as unknown as Win).__lifeborn.setSpeed(16))
  await page.waitForFunction(() => (window as unknown as Win).__lifeborn.simTime() >= 120, undefined, { timeout: TIMEOUT })
  if (years !== null) {
    await page.evaluate((y) => (window as unknown as Win).__lifeborn.setYears?.(y), years)
    await page.waitForFunction(() => ((window as unknown as Win).__lifeborn.paceInfo?.()?.paceScale ?? 1) < 1, undefined, { timeout: TIMEOUT })
    await page.waitForTimeout(3500)
    const line = await page.evaluate(() => (document.querySelector<HTMLElement>('.hud-focus')?.textContent ?? '').trim())
    const info = await page.evaluate(() => (window as unknown as Win).__lifeborn.paceInfo?.() ?? null)
    record('years', { yearsPerSecond: info === null ? null : Math.round(info.yearsPerSecond), slowed: (info?.paceScale ?? 1) < 1, focus: /^1 sec = /i.test(line) ? 'time scale' : line.toUpperCase() === 'PAUSED' ? 'Paused' : 'fact' })
  }
  await page.keyboard.press('Space')
  await waitPaused(page, true)
  await waitFocusPaused(page)
  await settleHud(page)
  const hudLabels = await labelsOf(page, '.hud .line:not(.hud-focus)')
  const hudText = await linesOf(page, '.hud .line')
  const focus = await page.evaluate(() => (document.querySelector<HTMLElement>('.hud-focus')?.textContent ?? '').trim())
  record('run', {
    hudLabels,
    focus: focus.toUpperCase() === 'PAUSED' ? 'Paused' : 'fact',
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
    habitableOrColdLine: firstLines.slice(0, 3).some((line) => /habitable|cold world/i.test(line)),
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

  const radiusBefore = await focusRadius(page)
  await page.mouse.move(640, 400)
  for (let step = 0; step < 16; step++) {
    await page.mouse.wheel(0, -240)
    await frames(page, 2)
  }
  await settle(page)
  const zoomed = await page.evaluate(() => {
    const cam = (window as unknown as Win).__lifeborn.cameraState()
    return { lock: cam.lock, mode: cam.mode, atMax: cam.zoom >= cam.maxZoom * 0.999 }
  })
  const radiusAfter = await focusRadius(page)
  record('zoom-into', { ...zoomed, grew: radiusAfter > radiusBefore, detailed: radiusAfter >= 30 })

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

  const rows = await page.evaluate(() => (window as unknown as Win).__lifeborn.galaxies().map((g) => ({ id: g.id, name: g.name, stars: g.stars })))
  const chosen = pickLargest(rows).id
  await page.evaluate((id) => (window as unknown as Win).__lifeborn.selectGalaxy(id), chosen)
  await settle(page)
  const row = await page.evaluate((id) => (window as unknown as Win).__lifeborn.galaxies().find((g) => g.id === id) ?? null, chosen)
  record('galaxy-outline', { selectedRowFound: row !== null, outlined: row?.outlined ?? null, labelShown: row?.labelShown ?? null })

  if (await shownAny(page, '.card-more-toggle[aria-expanded="false"]')) {
    await page.locator('.card-more-toggle').click()
    await settle(page)
  }
  const cardLabels = uniqueSorted((await shownTexts(page, ':is(.panel.card, .card-more) .line:not(.card-history-row)')).map(labelOf))
  record('galaxy-card', { cardOpen: await shownAny(page, '.panel.card'), labels: cardLabels })

  const link = await page.evaluate((id) => {
    const hook = (window as unknown as Win).__lifeborn
    const key = hook.galaxies().find((g) => g.id === id)?.key
    const record = hook.galaxyRecords().find((r) => r.key === key)
    const line = [...document.querySelectorAll<HTMLElement>('.panel.card .card-fact')].map((node) => node.dataset.tip ?? '').find((text) => /^ABOUT [\d,]+ STARS?$/i.test(text))
    const shown = Number(/^ABOUT ([\d,]+) STARS?$/i.exec(line ?? '')?.[1]?.replace(/,/g, ''))
    return { linked: key !== undefined, recordFound: record !== undefined, cardStarsAreRecord: record !== undefined && shown === record.stars }
  }, chosen)
  record('galaxy-link', link)

  const historyRows = await shownTexts(page, '.card-more .card-history-row')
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
