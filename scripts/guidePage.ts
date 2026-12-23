import type { Page } from 'playwright-core'

/* The page moves the guide pictures' scenes are made of (LB-124 guides): dev hooks, keys, and waits for the page to draw. */

type Win = Window & { __lifeborn: Record<string, (...args: never[]) => unknown> }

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

export async function escapeAll(page: Page): Promise<void> {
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

/* A loaded universe starts paused: a scene that waits for something to happen starts the clock. */
export async function runClock(page: Page): Promise<void> {
  if ((await page.locator('[data-action="pause"]').getAttribute('aria-label')) === 'Play') {
    await press(page, 'Space', 300)
  }
}

/* What a scene settled for, printed with the run's report: a fallback where the words promise more than the picture shows. */
export const sceneNotes: string[] = []
