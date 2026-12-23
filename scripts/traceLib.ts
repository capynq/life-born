import type { Page } from 'playwright-core'

export type Hook = {
  frame(): { epoch: string } | null
  simTime(): number
  setSpeed(rate: number): number
  bodies(): { id: number; kind: number; sysId: number }[]
  selectBody(id: number, follow: boolean): boolean
  selectionState(): { star: number | null; following: boolean; planet: number | null }
  cameraState(): { flight: string | null; lock: boolean; mode: string; zoom: number; maxZoom: number; targetScreen: [number, number] | null; following: boolean; followKind: string | null }
  closeActors(): { r: number; layer: number }[]
  galaxies(): { id: number; key?: number; name: string; stars: number; outlined: boolean; labelShown: boolean }[]
  galaxyRecords(): { key: number; stars: number }[]
  selectGalaxy(uid?: number): string | null
  setYears?(years: number): number
  paceInfo?(): { yearsPerSecond: number; paceScale: number } | null
}
export type Win = Window & { __lifeborn: Hook }
export type Facts = Record<string, unknown>
export type Layers = { closeUp: boolean; following: boolean; selected: boolean; mode: string }

export const TIMEOUT = 180_000

export const focusRadius = (page: Page): Promise<number> =>
  page.evaluate(() => Math.max(0, ...(window as unknown as Win).__lifeborn.closeActors().filter((actor) => actor.layer === 2 || actor.layer === 4).map((actor) => actor.r)))

export const frames = (page: Page, count = 2): Promise<void> =>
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

export const flightEnd = (page: Page): Promise<unknown> =>
  page.waitForFunction(() => (window as unknown as Win).__lifeborn.cameraState().flight === null, undefined, { timeout: TIMEOUT })

export const settle = async (page: Page): Promise<void> => {
  await flightEnd(page)
  await frames(page)
}

export const pillPaused = (page: Page): Promise<boolean> =>
  page.evaluate(() => {
    const pill = document.querySelector<HTMLElement>('.speed-pill')
    return pill !== null && !pill.hidden
  })

export const waitPaused = (page: Page, paused: boolean): Promise<unknown> =>
  page.waitForFunction(
    (want) => {
      const pill = document.querySelector<HTMLElement>('.speed-pill')
      return pill !== null && pill.hidden !== want
    },
    paused,
    { timeout: TIMEOUT },
  )

const SPACE_RETRY_MS = 500

/* Space does nothing for a while after the Big Bang, and nothing on the page says for how long: press until it takes. */
export const pressUntilPaused = async (page: Page): Promise<void> => {
  const until = Date.now() + TIMEOUT
  let took = false
  while (!took && Date.now() < until) {
    await page.keyboard.press('Space')
    took = await page.waitForFunction(() => document.querySelector<HTMLElement>('.speed-pill')?.hidden === false, undefined, { timeout: SPACE_RETRY_MS }).then(() => true, () => false)
  }
  if (!took) throw new Error('Space never paused after the Big Bang')
}

export const hudSnapshot = (page: Page): Promise<string> =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('.hud .line, .speed-pill, .controls .speed')].map((el) => `${el.hidden}:${el.hidden ? '' : (el.textContent ?? '').replace(/[\d.,]+/g, '#')}`).join('|'),
  )

export const SETTLE_SAMPLES = 3
export const SETTLE_TICK_MS = 250

export const settleHud = async (page: Page): Promise<void> => {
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

export const waitFocusPaused = (page: Page): Promise<unknown> =>
  page.waitForFunction(() => document.querySelector<HTMLElement>('.hud-focus')?.textContent?.trim().toUpperCase() === 'PAUSED', undefined, { timeout: TIMEOUT })

export const storyOpenOf = (page: Page): Promise<boolean> =>
  page.evaluate(() => {
    const panel = document.querySelector<HTMLElement>('.panel.codex')
    const body = document.querySelector<HTMLElement>('.codex-body[data-tab="story"]')
    return panel !== null && !panel.hidden && body !== null && !body.hidden
  })

export const storyBadgeCleared = (page: Page): Promise<boolean> =>
  page.evaluate(() => {
    const toggle = document.querySelector<HTMLElement>('.codex-toggle')
    return toggle !== null && !toggle.classList.contains('has-new')
  })

export const labelsOf = (page: Page, selector: string): Promise<string[]> =>
  page.evaluate((sel) => {
    const visible = [...document.querySelectorAll<HTMLElement>(sel)].filter((el) => !el.hidden)
    return visible.map((el) => {
      const words = (el.textContent ?? '').trim().split(/\s+/)
      const cut = words.findIndex((word) => /\d/.test(word))
      return (cut < 0 ? words : words.slice(0, cut)).join(' ')
    }).filter((label) => label !== '')
  }, selector)

export const linesOf = (page: Page, selector: string): Promise<string[]> =>
  page.evaluate((sel) => [...document.querySelectorAll<HTMLElement>(sel)].filter((el) => !el.hidden).map((el) => (el.textContent ?? '').trim()), selector)

export const panelOpen = (page: Page, selector: string): Promise<boolean> =>
  page.evaluate((sel) => {
    const el = document.querySelector<HTMLElement>(sel)
    return el !== null && el.isConnected && !el.hidden
  }, selector)

export const layersOf = (page: Page): Promise<Layers> =>
  page.evaluate(() => {
    const hook = (window as unknown as Win).__lifeborn
    const sel = hook.selectionState()
    const cam = hook.cameraState()
    return { closeUp: cam.mode !== 'system', following: sel.following, selected: sel.star !== null || sel.planet !== null, mode: cam.mode }
  })

export const layerClosed = (before: Layers, after: Layers): string => {
  if (before.closeUp && !after.closeUp) return 'close-up'
  if (before.following && !after.following) return 'following'
  if (before.selected && !after.selected) return 'selection'
  return 'none'
}

export const kindOf = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const sel = (window as unknown as Win).__lifeborn.selectionState()
    if (sel.planet !== null) return 'planet'
    return sel.star !== null ? 'star' : 'none'
  })

export const centredOnTarget = (page: Page): Promise<boolean> =>
  page.evaluate(() => {
    const target = (window as unknown as Win).__lifeborn.cameraState().targetScreen
    return target !== null && Math.abs(target[0] - innerWidth / 2) < 4 && Math.abs(target[1] - innerHeight / 2) < 4
  })

export const crumbCount = (page: Page): Promise<number> =>
  page.evaluate(() => {
    const nav = document.querySelector<HTMLElement>('nav.breadcrumb')
    return nav === null || nav.hidden ? 0 : nav.querySelectorAll('.crumb').length
  })

export const cardFirstLines = (page: Page): Promise<string[]> => linesOf(page, ':is(.panel.card, .card-more) .line')

export const cardRowKeys = async (page: Page): Promise<string[]> => labelsOf(page, ':is(.panel.card, .card-more) .line')

export const zoomBucket = (zoom: number): number => Number(zoom.toPrecision(2))

export const fleshed = (text: string): string => text.replace(/\d[\d.,]*/g, '#')

export const hasHabitable = (lines: string[]): boolean | null => {
  const planets = lines.find((line) => /^planets/i.test(line))
  if (planets === undefined) return null
  const match = /([\d,.]+) habitable/i.exec(planets)
  return match !== null && Number(match[1].replace(/,/g, '')) > 0
}

export const shownTexts = (page: Page, selector: string): Promise<string[]> =>
  page.evaluate(
    (sel) => [...document.querySelectorAll<HTMLElement>(sel)].filter((el) => el.getClientRects().length > 0).map((el) => (el.textContent ?? '').trim()),
    selector,
  )

export const shownAny = (page: Page, selector: string): Promise<boolean> =>
  page.evaluate((sel) => [...document.querySelectorAll<HTMLElement>(sel)].some((el) => el.getClientRects().length > 0), selector)

export const watchToasts = (): void => {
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

export const GALAXY_PATTERNS: [RegExp, string][] = [
  [/^First disc galaxy/, 'first-disc'],
  [/^First galaxy merger/, 'first-merger'],
  [/^First quasar/, 'first-quasar'],
  [/^(A galaxy forms|The first galaxies form)/, 'galaxy-forms'],
  [/ disperses$/, 'galaxy-disperses'],
  [/bursting with new stars/, 'galaxy-bursts'],
  [/ becomes an? .*galaxy$/, 'galaxy-becomes'],
  [/absorbs a small group/, 'galaxy-absorbs'],
  [/core (awakens|quiets)$/, 'galaxy-core'],
  [/^The central black holes/, 'galaxy-merge'],
  [/ and .* merge$/, 'galaxy-merge'],
]

export const categoryOf = (text: string): string => {
  const hit = GALAXY_PATTERNS.find(([pattern]) => pattern.test(text))
  if (hit !== undefined) return hit[1]
  if (/galax/i.test(text)) return 'galaxy-other'
  if (/star/i.test(text)) return 'star'
  if (/planet|world/i.test(text)) return 'planet'
  if (/Big Bang|Inflation|Space stops|Slowing/.test(text)) return 'cosmos'
  return 'other'
}

export const isGalaxyKind = (kind: string): boolean => kind.startsWith('galaxy') || kind.startsWith('first-')

export const labelOf = (text: string): string => (text.split(/\s+/).find((word) => /^[A-Za-z]{2,}$/.test(word)) ?? 'TEXT').toUpperCase()

export const uniqueSorted = (values: string[]): string[] => [...new Set(values)].sort()

export const STAR_BAND = 3

/* The trace's largest galaxy. Star counts drift by a few between runs (the pause lands on a different step), so every galaxy within STAR_BAND stars of the top count is a tie, and the tie goes to the lowest name, which an anchor id fixes. */
export function pickLargest<Row extends { id: number; name: string; stars: number }>(rows: readonly Row[], band = STAR_BAND): Row {
  const top = Math.max(...rows.map((row) => row.stars))
  return rows.filter((row) => row.stars >= top - band).reduce((best, row) => (row.name < best.name ? row : best))
}
