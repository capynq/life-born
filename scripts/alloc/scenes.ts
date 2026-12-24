import type { Page } from 'playwright-core'
import type { ProbeWindow } from './pageWindow'

export interface Scene {
  save: string
  /* Brings the loaded page to what is measured. */
  stand(page: Page): Promise<void>
}

const rest = (page: Page, ms: number): Promise<void> => page.waitForTimeout(ms)

async function largestGalaxy(page: Page): Promise<void> {
  await page.evaluate(() => (window as ProbeWindow).__lifeborn.selectGalaxy())
  await rest(page, 1500)
  await page.keyboard.press('Escape')
}

/* The first living home world, in a fixed order, so two runs of one save stand at the same one. */
function homeWorld(page: Page): Promise<{ host: number; slot: number }> {
  return page.evaluate(() => {
    const living = (window as ProbeWindow).__lifeborn
      .worlds()
      .worlds.filter((r) => r.ended < 0)
      .sort((a, b) => a.host - b.host || a.slot - b.slot)
    return { host: living[0].host, slot: living[0].slot }
  })
}

export const SCENES: Record<string, Scene> = {
  map: { save: 'late.lifeborn', stand: largestGalaxy },
  civ: {
    save: 'late.lifeborn',
    async stand(page) {
      await largestGalaxy(page)
      await page.keyboard.press('v')
    },
  },
  system: {
    save: 'space-age.lifeborn',
    async stand(page) {
      const { host } = await homeWorld(page)
      await page.evaluate((id) => (window as ProbeWindow).__lifeborn.selectBody(id, true), host)
      await rest(page, 500)
      await page.keyboard.press('Enter')
    },
  },
  close: {
    save: 'city-age.lifeborn',
    async stand(page) {
      const { host, slot } = await homeWorld(page)
      await page.evaluate(([h, s]) => (window as ProbeWindow).__lifeborn.selectWorld(h, s), [host, slot])
      await rest(page, 500)
      await page.keyboard.press('Enter')
      await rest(page, 2500)
      await page.mouse.move(720, 400)
      for (let notch = 0; notch < 5; notch++) {
        await page.mouse.wheel(0, -200)
        await rest(page, 250)
      }
    },
  },
}
