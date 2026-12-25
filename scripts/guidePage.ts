import type { Page } from 'playwright-core'
import type { Box } from './guideScene.types'

/* The page moves the guide pictures' scenes are made of (LB-124 guides): dev hooks, keys, and waits for the page to draw. */

type Win = Window & { __lifeborn: Record<string, (...args: never[]) => unknown> }

/* A highlight stands this far out from its part. */
export const MARK_PAD = 3
/* Where the pointer rests: on the map, over no window. */
const REST = { x: 700, y: 200 }

export const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

export const hook = <T>(page: Page, name: string, ...args: unknown[]): Promise<T> =>
  page.evaluate(({ n, a }) => ((window as unknown as Win).__lifeborn[n] as (...x: unknown[]) => unknown)(...a) as T, { n: name, a: args })

async function frames(page: Page, count = 4): Promise<void> {
  await page.evaluate((n) => new Promise<void>((resolve) => {
    let left = n
    const tick = (): void => {
      left -= 1
      if (left <= 0) {
        resolve()
      } else {
        requestAnimationFrame(tick)
      }
    }
    requestAnimationFrame(tick)
  }), count)
}

export async function settle(page: Page, ms = 900): Promise<void> {
  await sleep(ms)
  await frames(page, 4)
}

/* Nothing picked and no panel open, the card's own second panel too: it stays open from card to card. */
export async function escapeAll(page: Page): Promise<void> {
  if (await shown(page, '.people-more')) {
    await page.locator('.people-tools .btn[aria-controls="people-more"]').click()
  } else if (await shown(page, '.card-more')) {
    await page.locator('.card-more-toggle').click()
  }
  for (let k = 0; k < 4; k++) {
    await page.keyboard.press('Escape')
    await sleep(120)
  }
}

export async function shown(page: Page, selector: string): Promise<boolean> {
  return page.evaluate((s) => [...document.querySelectorAll(s)].some((n) => n.getClientRects().length > 0), selector)
}

export async function press(page: Page, key: string, wait = 700): Promise<void> {
  await page.keyboard.press(key)
  await settle(page, wait)
}

/* The pointer off every window, so that no tip is up. */
export async function rest(page: Page, wait = 600): Promise<void> {
  await page.mouse.move(REST.x, REST.y)
  await settle(page, wait)
}

async function clockIs(page: Page, label: 'Play' | 'Pause'): Promise<boolean> {
  return (await page.locator('[data-action="pause"]').getAttribute('aria-label')) === label
}

/* A loaded universe starts paused: a scene that waits for something to happen starts the clock. */
export async function runClock(page: Page): Promise<void> {
  if (await clockIs(page, 'Play')) {
    await press(page, 'Space', 300)
  }
}

export async function stopClock(page: Page): Promise<void> {
  if (await clockIs(page, 'Pause')) {
    await press(page, 'Space', 300)
  }
}

/* Runs the clock at its fastest for `ms`, then stops it at its default pace: what the page notes only as it changes (star counts, news, eras) has then something to show. */
export async function runFast(page: Page, ms: number): Promise<void> {
  await runClock(page)
  await hook(page, 'setYears', 180e6)
  await sleep(ms)
  await hook(page, 'setYears', 2.8e6)
  await stopClock(page)
  await settle(page, 1200)
}

/* The box round every shown match, or null for none. */
export async function boxOf(page: Page, selectors: readonly string[]): Promise<Box | null> {
  return page.evaluate((list) => {
    const rects = list.flatMap((s) => [...document.querySelectorAll(s)].filter((n) => n.getClientRects().length > 0).map((n) => n.getBoundingClientRect()))
    if (rects.length === 0) {
      return null
    }
    const x = Math.min(...rects.map((r) => r.left))
    const y = Math.min(...rects.map((r) => r.top))
    return { x, y, w: Math.max(...rects.map((r) => r.right)) - x, h: Math.max(...rects.map((r) => r.bottom)) - y }
  }, selectors)
}

export async function unionCrop(page: Page, selectors: readonly string[], pad = 8): Promise<Box> {
  const box = await boxOf(page, selectors)
  if (box === null) {
    throw new Error(`${selectors.join(', ')} not shown`)
  }
  return { x: box.x - pad, y: box.y - pad, w: box.w + 2 * pad, h: box.h + 2 * pad }
}

/* A highlight round shown elements, in the picture's own pixels. */
export async function markOn(page: Page, crop: Box, selectors: readonly string[]): Promise<Box | null> {
  const box = await boxOf(page, selectors)
  return box === null ? null : { x: Math.round(box.x - crop.x - MARK_PAD), y: Math.round(box.y - crop.y - MARK_PAD), w: Math.round(box.w + 2 * MARK_PAD), h: Math.round(box.h + 2 * MARK_PAD) }
}

/* What a scene settled for, printed with the run's report: a fallback where the words promise more than the picture shows. */
export const sceneNotes: string[] = []
