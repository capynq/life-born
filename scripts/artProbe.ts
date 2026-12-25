import { mkdirSync, rmdirSync, writeFileSync } from 'node:fs'
import { chromium, type Browser, type Page } from 'playwright-core'
import { askNow, stageAsks, type StagedAsk } from './artProbeAsk'

/* The HUD's pictures on whole device pixels (LB-127 follow-up). Boots a saved universe, brings each HUD window and each card kind and tab on screen, and lists every `.art` element and every canvas in #ui whose left, top, width or height times the device pixel ratio is not a whole number (tolerance 0.01 device px, 0.06 at a fractional ratio, where layout units of 1/64 px cannot hold a device pixel exactly). Toasts, hints and the speed pill are hidden for the probe. Questions are staged (artProbeAsk.ts), and the look-back also fails when two of its moments touch.
   bun scripts/artProbe.ts --url http://127.0.0.1:5289
   Env: SAVE=<file.lifeborn> (required); DPRS (1,1.5,2), VIEWS (1280x800,1440x900), SCALES (1,1.25,1.5): the combinations; ONLY=state,state limits the states; OUT=<file.json> keeps the offenders and the notes (a state that failed to open is a note, not a pass) and `unseen`, the pictures no state of the run brought on screen, which were not measured; WHY=1 adds the fractional ancestors of each offender; TURN_MS closes the browser after that long; ART_LOCK=<dir> is taken (mkdir, retried every 30 s) before the browser starts and removed after; CHROME_PATH as in shoot.ts. Exits 1 when anything is left. */

const env = process.env
const base = process.argv[process.argv.indexOf('--url') + 1]
const csv = (name: string, fallback: string): string[] => (env[name] ?? fallback).split(',')
const only = env.ONLY === undefined ? null : new Set(env.ONLY.split(','))
/* The growth line is out only once a people's star count has moved, which a paused save never shows: it is kept out here. */
const HIDE = '.card-more .card-civ-spark[hidden] { display: block !important; } .toasts, .hint, .dark-skip, .title-card, .speed-pill, .tooltip { visibility: hidden !important; } #ui * { transition: none !important; animation: none !important; caret-color: transparent; }'

type Win = Window & { __lifeborn: Record<string, (...args: never[]) => unknown> }
const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))
const hook = <T>(page: Page, name: string, ...args: unknown[]): Promise<T> => page.evaluate(({ n, a }) => ((window as unknown as Win).__lifeborn[n] as (...x: unknown[]) => unknown)(...a) as T, { n: name, a: args })
const shown = (page: Page, selector: string): Promise<boolean> => page.evaluate((s) => [...document.querySelectorAll(s)].some((n) => n.getClientRects().length > 0), selector)

async function settle(page: Page, ms = 500): Promise<void> {
  await sleep(ms)
  await page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
}

async function keys(page: Page, key: string, ms = 500): Promise<void> {
  await page.keyboard.press(key)
  await settle(page, ms)
}

async function escapeAll(page: Page): Promise<void> {
  for (let k = 0; k < 4; k++) {
    await page.keyboard.press('Escape')
    await sleep(100)
  }
  await settle(page, 300)
}

async function idle(page: Page): Promise<void> {
  await page.mouse.move(640, 790)
  await settle(page, 700)
}

/* States that show a people's card, and all that measure nothing when no card is open. */
const PEOPLE_STATES = new Set(['civ', 'civ-more', 'people-story', 'look-back', 'ask', 'ask-two'])
const CARD_STATES = new Set(['world', 'world-hand', 'civ', 'civ-more', 'star', 'moon', 'planet', 'planet-more', 'hole', 'neutron', 'dwarf', 'rogue', 'binary', 'binary-sun', 'galaxy', 'people-story', 'look-back', 'ask', 'ask-two', 'ask-gone'])

/* The picture of the place the card shows, in its row of pictures: a click opens its own side. */
const HERE = ".card-system [aria-current='true']"

/* J flies to each civilisation's capital in turn until one sits on a world (the card then has a Civilisation tab). */
async function civPlace(page: Page): Promise<void> {
  await escapeAll(page)
  for (let k = 0; k < 20; k++) {
    await keys(page, 'j', 2500)
    const onWorld = await page.evaluate(() => document.querySelector(".card-system .strip-slot[aria-current='true']") !== null)
    if ((await shown(page, '#card-tab-civ')) && onWorld) {
      return
    }
  }
  throw new Error('no civilisation world')
}

async function boot(page: Page): Promise<void> {
  await stageAsks(page)
  await page.goto(`${base}/?threads=2&resume=0&director=0`, { waitUntil: 'load', timeout: 120000 })
  await page.waitForFunction('window.__lifeborn?.frame() != null', undefined, { timeout: 90000 })
  await page.keyboard.press(',')
  await sleep(600)
  const [chooser] = await Promise.all([page.waitForEvent('filechooser', { timeout: 10000 }), page.getByRole('button', { name: /Open…/ }).first().click()])
  await chooser.setFiles(env.SAVE ?? '')
  await sleep(4000)
  await page.getByRole('button', { name: 'Continue' }).first().click({ timeout: 30000 })
  await page.waitForFunction('window.__lifeborn?.bodies().length > 100', undefined, { timeout: 90000 })
  await page.addStyleTag({ content: HIDE })
  if ((await page.locator('[data-action="pause"]').getAttribute('aria-label')) === 'Pause') {
    await keys(page, 'Space', 300)
  }
}

async function setScale(page: Page, scale: number): Promise<void> {
  await escapeAll(page)
  const button = page.locator('#ui button').filter({ hasText: new RegExp(`^${scale}×$`) }).first()
  for (let k = 0; k < 3 && !(await button.isVisible()); k++) {
    await keys(page, ',', 900)
  }
  await button.click()
  await settle(page, 400)
  await escapeAll(page)
}

interface Offender {
  sel: string
  off: Record<string, number>
  why: string[]
}

interface Measured {
  offenders: Offender[]
  seen: string[]
  unseen: string[]
}

function measure(why: boolean): Measured {
  const dpr = window.devicePixelRatio
  const frac = (v: number): number => Math.abs(v * dpr - Math.round(v * dpr))
  const tolerance = Number.isInteger(dpr) ? 0.01 : 0.06
  const round2 = (v: number): number => Math.round(v * 100) / 100
  const name = (n: Element): string => `${n.tagName.toLowerCase()}${[...n.classList].filter((c) => !/^(is|has|no)-/.test(c)).map((c) => `.${c}`).join('')}`
  const pathOf = (n: Element): string => [n.parentElement?.parentElement, n.parentElement, n].flatMap((p) => (p == null || p.id === 'ui' ? [] : [name(p)])).join(' ')
  const out: Offender[] = []
  const seen = new Set<string>()
  const unseen = new Set<string>()
  for (const n of document.querySelectorAll('#ui .art, #ui canvas')) {
    if (!n.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) {
      unseen.add(pathOf(n))
      continue
    }
    const r = n.getBoundingClientRect()
    if (r.width === 0 || r.height === 0 || r.right < 0 || r.bottom < 0 || r.left > innerWidth || r.top > innerHeight) {
      unseen.add(pathOf(n))
      continue
    }
    seen.add(pathOf(n))
    const off: Record<string, number> = {}
    for (const k of ['left', 'top', 'width', 'height'] as const) {
      if (frac(r[k]) > tolerance) {
        off[k] = round2(frac(r[k]))
      }
    }
    if (Object.keys(off).length === 0) {
      continue
    }
    const chain: string[] = []
    for (let p = n.parentElement; p !== null && p.id !== 'ui' && chain.length < 12; p = p.parentElement) {
      const pr = p.getBoundingClientRect()
      chain.push(`${name(p)}${frac(pr.left) > tolerance || frac(pr.top) > tolerance ? `@${round2(pr.left)},${round2(pr.top)}` : ''}`)
    }
    out.push({ sel: pathOf(n), off, why: why ? chain.filter((c) => c.includes('@')) : [] })
  }
  return { offenders: out, seen: [...seen], unseen: [...unseen] }
}

interface State {
  name: string
  run(page: Page): Promise<void>
}

const closed = (key: string, wait = 900) => async (page: Page): Promise<void> => {
  await escapeAll(page)
  await keys(page, key, wait)
}

const selectBody = (what: string, find: (page: Page) => Promise<number | undefined>) => async (page: Page): Promise<void> => {
  await escapeAll(page)
  const id = await find(page)
  if (id === undefined || !(await hook<boolean>(page, 'selectBody', id, false))) {
    throw new Error(`no ${what}`)
  }
  await settle(page, 1200)
}

/* The panel behind the more key of the card that shows, opened or closed. */
const more = async (p: Page): Promise<void> => {
  await p.locator((await shown(p, '.people-card')) ? '.people-tools .btn[aria-controls="people-more"]' : '.card-more-toggle').click()
  await idle(p)
}

/* No two moments of the look-back touch in a row. */
async function apart(p: Page): Promise<void> {
  const touching = await p.evaluate(() => {
    const boxes = [...document.querySelectorAll('.story-moment')].map((n) => n.getBoundingClientRect()).filter((r) => r.width > 0)
    return boxes.slice(1).flatMap((r, k) => (r.top < boxes[k].bottom && r.left <= boxes[k].right && r.right >= boxes[k].left ? [Math.round(r.left)] : []))
  })
  if (touching.length > 0) {
    throw new Error(`moments touch at ${touching.join(', ')}`)
  }
}

/* Lets the clock run a moment with these questions waiting (or none), then stops it again. */
async function ask(p: Page, tps: readonly number[]): Promise<void> {
  const civs = (await hook<{ civs: { id: number }[] }>(p, 'civs')).civs
  await askNow(p, tps.map((tp, k): StagedAsk => [civs[(k + 1) % civs.length].id, tp, civs[0].id, 38 + k]))
  await keys(p, 'Space', 400)
  await hook(p, 'setYears', 0.25)
  await settle(p, 1200)
  await keys(p, 'Space', 400)
  await idle(p)
  if ((await shown(p, '.people-card.is-asked')) !== tps.length > 0) {
    throw new Error(tps.length > 0 ? 'no question' : 'the question stayed')
  }
}

const STATES: State[] = [
  { name: 'base', run: closed('Escape', 600) },
  {
    name: 'world',
    run: async (p) => {
      await civPlace(p)
      await p.locator(HERE).first().click()
      await idle(p)
    },
  },
  {
    name: 'world-hand',
    run: async (p) => {
      await hook(p, 'handGrant', 12)
      await settle(p, 2000)
      const world = await hook<{ verdicts: Record<string, { refusal: number } | null> } | null>(p, 'handWorld')
      await hook(p, 'handPreview', ['comet', 'warmer', 'cooler', 'shield'].find((k) => world?.verdicts[k]?.refusal === 0) ?? 'shield')
      await settle(p, 1500)
    },
  },
  {
    name: 'civ',
    run: async (p) => {
      await hook(p, 'handCancel')
      await p.locator('#card-tab-civ').click()
      await idle(p)
    },
  },
  { name: 'civ-more', run: more },
  {
    name: 'people-story',
    run: async (p) => {
      if (await shown(p, '.people-more')) {
        await more(p)
      }
      await p.locator('.people-back').click()
      await idle(p)
      if (!(await shown(p, '.people-story'))) {
        throw new Error('no look-back')
      }
      await apart(p)
    },
  },
  {
    name: 'look-back',
    run: async (p) => {
      const looks = p.locator('.story-age.is-key')
      const homes = (await hook<{ worlds: { host: number; slot: number; ended: number }[] }>(p, 'worlds')).worlds.filter((w) => w.ended < 0)
      for (const home of homes) {
        await escapeAll(p)
        if (!(await hook<boolean>(p, 'selectWorld', home.host, home.slot))) {
          continue
        }
        await settle(p, 800)
        if (!(await shown(p, '.people-card'))) {
          await p.locator('#card-tab-civ').click()
        }
        await p.locator('.people-back').click()
        await settle(p, 1500)
        if ((await looks.count()) > 0) {
          break
        }
      }
      if ((await looks.count()) === 0) {
        throw new Error('no age to look back at')
      }
      await looks.last().click()
      await settle(p, 3000)
      if (!(await shown(p, '.look-back'))) {
        throw new Error('the look back window did not open')
      }
    },
  },
  { name: 'ask', run: async (p) => { await keys(p, 'Escape', 300); await ask(p, [4]) } },
  { name: 'ask-two', run: (p) => ask(p, [2, 3]) },
  {
    name: 'ask-hidden',
    run: async (p) => {
      await keys(p, 'u', 600)
      if (!(await shown(p, '.ask-sign'))) {
        throw new Error('no sign')
      }
    },
  },
  {
    name: 'ask-gone',
    run: async (p) => {
      if (await shown(p, '.ask-sign')) {
        await keys(p, 'u', 400)
      }
      await ask(p, [])
    },
  },
  {
    name: 'star',
    run: async (p) => {
      await civPlace(p)
      await p.locator('.sys-star').click()
      await idle(p)
    },
  },
  {
    name: 'moon',
    run: async (p) => {
      await escapeAll(p)
      if ((await hook<string | null>(p, 'selectPlanet', true)) === null) {
        throw new Error('no moon')
      }
      await settle(p, 1500)
    },
  },
  { name: 'planet', run: async (p) => { await escapeAll(p); await hook(p, 'selectPlanet', false); await settle(p, 1500) } },
  { name: 'planet-more', run: more },
  { name: 'hole', run: selectBody('black hole', async (p) => (await hook<{ id: number; kind: number }[]>(p, 'bodies')).find((b) => b.kind === 3)?.id) },
  { name: 'neutron', run: selectBody('neutron star', async (p) => (await hook<{ id: number; kind: number }[]>(p, 'bodies')).find((b) => b.kind === 8)?.id) },
  { name: 'dwarf', run: selectBody('white dwarf', async (p) => (await hook<{ id: number; kind: number }[]>(p, 'bodies')).find((b) => b.kind === 7)?.id) },
  { name: 'rogue', run: selectBody('rogue planet', async (p) => (await hook<{ id: number; kind: number }[]>(p, 'bodies')).find((b) => b.kind === 1)?.id) },
  { name: 'binary', run: selectBody('binary', async (p) => (await hook<{ id: number }[]>(p, 'pairs'))[0]?.id) },
  {
    name: 'binary-sun',
    run: async (p) => {
      await p.locator('.sys-sun').last().click()
      await settle(p, 1500)
    },
  },
  { name: 'galaxy', run: async (p) => { await escapeAll(p); await hook(p, 'selectGalaxy'); await settle(p, 1500) } },
  {
    name: 'saved',
    run: async (p) => {
      await civPlace(p)
      if ((await p.locator('.card-bookmark').first().getAttribute('aria-pressed')) !== 'true') {
        await keys(p, 'b', 400)
      }
      await closed('y', 1200)(p)
    },
  },
  { name: 'story', run: closed('l', 1500) },
  { name: 'timeline', run: closed('t', 1500) },
  { name: 'finder', run: closed('g') },
  { name: 'settings', run: closed(',') },
  { name: 'codex', run: closed('x') },
  { name: 'help', run: closed('h') },
  { name: 'civ-map', run: closed('v', 1500) },
]

interface Row {
  sel: string
  states: string[]
  combos: string[]
  worst: Record<string, number>
  why: string[]
}

/* The flag makes the ratio a real one: an emulated ratio lays the page out in CSS px, where a 1 px line is 1.5 device px and rounding adds up; a screen at 150% lays it out in device px. */
const launch = (dpr: number): Promise<Browser> =>
  chromium.launch({ ...(env.CHROME_PATH === undefined ? { channel: 'chrome' } : { executablePath: env.CHROME_PATH }), headless: true, args: [`--force-device-scale-factor=${dpr}`] })

async function probe(found: Record<string, Row>, notes: string[], met: Map<string, boolean>): Promise<void> {
  for (const dpr of csv('DPRS', '1,1.5,2').map(Number)) {
    const browser = await launch(dpr)
    const turn = env.TURN_MS === undefined ? undefined : setTimeout(() => {
      notes.push('out of time: the browser was closed')
      void browser.close()
    }, Number(env.TURN_MS))
    try {
      const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: dpr })).newPage()
      page.on('pageerror', (e) => notes.push(`page error: ${e.message}`))
      await boot(page)
      for (const scale of csv('SCALES', '1,1.25,1.5').map(Number)) {
        await setScale(page, scale)
        for (const view of csv('VIEWS', '1280x800,1440x900')) {
          const [w, h] = view.split('x').map(Number)
          await page.setViewportSize({ width: w, height: h })
          await settle(page, 600)
          const combo = `dpr${dpr}/s${scale}/${w}`
          for (const state of STATES.filter((s) => only === null || only.has(s.name))) {
            try {
              await state.run(page)
              if (CARD_STATES.has(state.name) && !(await shown(page, PEOPLE_STATES.has(state.name) ? '.people-card' : '.card'))) {
                throw new Error('no card')
              }
            } catch (error) {
              notes.push(`${combo} ${state.name}: ${(error as Error).message.split('\n')[0]}`)
              continue
            }
            const measured = await page.evaluate(measure, env.WHY === '1')
            measured.unseen.forEach((sel) => met.set(sel, met.get(sel) ?? false))
            measured.seen.forEach((sel) => met.set(sel, true))
            for (const o of measured.offenders) {
              const row = (found[o.sel] ??= { sel: o.sel, states: [], combos: [], worst: {}, why: o.why })
              row.states = [...new Set([...row.states, state.name])]
              row.combos = [...new Set([...row.combos, combo])]
              for (const [axis, v] of Object.entries(o.off)) {
                row.worst[axis] = Math.max(row.worst[axis] ?? 0, v)
              }
            }
          }
        }
      }
    } finally {
      clearTimeout(turn)
      await browser.close()
    }
  }
}

async function main(): Promise<void> {
  const found: Record<string, Row> = {}
  const notes: string[] = []
  const met = new Map<string, boolean>()
  const lock = env.ART_LOCK
  for (let k = 0; lock !== undefined && k < 40; k++) {
    try {
      mkdirSync(lock)
      break
    } catch {
      await sleep(30000)
    }
  }
  try {
    await probe(found, notes, met)
  } finally {
    if (lock !== undefined) {
      rmdirSync(lock)
    }
  }
  const rows = Object.values(found)
  for (const r of rows) {
    const via = r.why.length > 0 ? ` | via ${r.why.slice(0, 3).join(' ')}` : ''
    console.log(`${r.states.join(',')} | ${r.sel} | ${r.combos.length} combos | ${JSON.stringify(r.worst)} | ${r.combos.slice(0, 3).join(' ')}${via}`)
  }
  for (const n of notes) {
    console.log(`  note: ${n}`)
  }
  const unseen = [...met].filter(([, seen]) => !seen).map(([sel]) => sel).sort()
  console.log(`${rows.length} offenders; ${met.size - unseen.length} kinds of picture measured, ${unseen.length} never on screen`)
  if (env.OUT !== undefined) {
    writeFileSync(env.OUT, `${JSON.stringify({ rows, notes, seen: [...met.keys()].filter((sel) => met.get(sel)), unseen }, null, 1)}\n`)
  }
  process.exitCode = rows.length > 0 ? 1 : 0
}

await main()
