import { mkdirSync, rmdirSync, writeFileSync } from 'node:fs'
import { chromium, type Browser, type Page } from 'playwright-core'

/* The HUD's pictures on whole device pixels (LB-127 follow-up). Boots a saved universe, brings each HUD window and each card kind and tab on screen, and lists every `.art` element and every canvas in #ui whose left, top, width or height times the device pixel ratio is not a whole number (tolerance 0.01 device px, 0.06 at a fractional ratio, where layout units of 1/64 px cannot hold a device pixel exactly). Toasts, hints, the breadcrumb and the speed pill are hidden for the probe, and the ask panel is not opened.
   bun scripts/artProbe.ts --url http://127.0.0.1:5289
   Env: SAVE=<file.lifeborn> (required); DPRS (1,1.5,2), VIEWS (1280x800,1440x900), SCALES (1,1.25,1.5): the combinations; ONLY=state,state limits the states; OUT=<file.json> keeps the offenders and the notes (a state that failed to open is a note, not a pass); WHY=1 adds the fractional ancestors of each offender; ART_LOCK=<dir> is taken (mkdir, retried every 30 s) before the browser starts and removed after; CHROME_PATH as in shoot.ts. Exits 1 when anything is left. */

const env = process.env
const base = process.argv[process.argv.indexOf('--url') + 1]
const csv = (name: string, fallback: string): string[] => (env[name] ?? fallback).split(',')
const only = env.ONLY === undefined ? null : new Set(env.ONLY.split(','))
const HIDE = '.toasts, .hint, .title-card, .speed-pill, .tooltip, .breadcrumb { visibility: hidden !important; } #ui * { transition: none !important; animation: none !important; caret-color: transparent; }'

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

/* J flies to each civilisation's capital in turn until one sits on a world (the card then has a Civilisation tab). */
async function civPlace(page: Page): Promise<void> {
  await escapeAll(page)
  for (let k = 0; k < 20; k++) {
    await keys(page, 'j', 2500)
    const word = await page.evaluate(() => document.querySelector('#card-tab-main')?.textContent ?? '')
    if ((await shown(page, '#card-tab-civ')) && word === 'World') {
      return
    }
  }
  throw new Error('no civilisation world')
}

async function boot(page: Page): Promise<void> {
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
  await keys(page, ',', 600)
  await page.locator('#ui button').filter({ hasText: new RegExp(`^${scale}×$`) }).first().click()
  await settle(page, 400)
  await escapeAll(page)
}

interface Offender {
  sel: string
  off: Record<string, number>
  why: string[]
}

function measure(why: boolean): Offender[] {
  const dpr = window.devicePixelRatio
  const frac = (v: number): number => Math.abs(v * dpr - Math.round(v * dpr))
  const tolerance = Number.isInteger(dpr) ? 0.01 : 0.06
  const round2 = (v: number): number => Math.round(v * 100) / 100
  const name = (n: Element): string => `${n.tagName.toLowerCase()}${[...n.classList].filter((c) => !c.startsWith('is-')).map((c) => `.${c}`).join('')}`
  const out: Offender[] = []
  for (const n of document.querySelectorAll('#ui .art, #ui canvas')) {
    if (!n.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) {
      continue
    }
    const r = n.getBoundingClientRect()
    if (r.width === 0 || r.height === 0 || r.right < 0 || r.bottom < 0 || r.left > innerWidth || r.top > innerHeight) {
      continue
    }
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
    const parents = chain.slice(0, 2).map((c) => c.replace(/@.*/, '')).reverse().join(' ')
    out.push({ sel: `${parents} ${name(n)}`, off, why: why ? chain.filter((c) => c.includes('@')) : [] })
  }
  return out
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

const STATES: State[] = [
  { name: 'base', run: closed('Escape', 600) },
  {
    name: 'world',
    run: async (p) => {
      await civPlace(p)
      await p.locator('#card-tab-main').click()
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
  { name: 'watch', run: (p) => keys(p, 'w', 5000) },
  {
    name: 'look-back',
    run: async (p) => {
      const looks = p.locator('.watch-seg.is-look')
      if ((await looks.count()) === 0) {
        throw new Error('no stage to look back at')
      }
      await looks.last().dispatchEvent('click')
      await settle(p, 3000)
      if (!(await shown(p, '.look-back'))) {
        throw new Error('the look back window did not open')
      }
    },
  },
  {
    name: 'star',
    run: async (p) => {
      await civPlace(p)
      await p.locator('.back-link').click()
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
  { name: 'hole', run: selectBody('black hole', async (p) => (await hook<{ id: number; kind: number }[]>(p, 'bodies')).find((b) => b.kind === 3)?.id) },
  { name: 'binary', run: selectBody('binary', async (p) => (await hook<{ id: number }[]>(p, 'pairs'))[0]?.id) },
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

async function probe(browser: Browser, found: Record<string, Row>, notes: string[]): Promise<void> {
  for (const dpr of csv('DPRS', '1,1.5,2').map(Number)) {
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
          } catch (error) {
            notes.push(`${combo} ${state.name}: ${(error as Error).message.split('\n')[0]}`)
            continue
          }
          for (const o of await page.evaluate(measure, env.WHY === '1')) {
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
    await page.context().close()
  }
}

async function main(): Promise<void> {
  const found: Record<string, Row> = {}
  const notes: string[] = []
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
    const browser = await chromium.launch(env.CHROME_PATH === undefined ? { channel: 'chrome', headless: true } : { executablePath: env.CHROME_PATH, headless: true })
    try {
      await probe(browser, found, notes)
    } finally {
      await browser.close()
    }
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
  console.log(`${rows.length} offenders`)
  if (env.OUT !== undefined) {
    writeFileSync(env.OUT, `${JSON.stringify({ rows, notes }, null, 1)}\n`)
  }
  process.exitCode = rows.length > 0 ? 1 : 0
}

await main()
