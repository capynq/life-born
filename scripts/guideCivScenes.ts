import type { Page } from 'playwright-core'
import { TP } from '../src/systems/civ/config'
import { askNow } from './artProbeAsk'
import { escapeAll, hook, markOn, press, rest, runClock, runFast, sceneNotes, settle, shown, stopClock, unionCrop } from './guidePage'
import type { Box, Scene } from './guideScene.types'

/* The guide pictures of peoples (LB-124 guides, LB-135): the top line, the bar, the rail of flags, a home world, a people's side of the card, watching them, looking back and their questions. */

/* The picture of the place the card shows, in its row of pictures: a click opens its own side. */
const HERE = ".card-system [aria-current='true']"
/* How long the clock runs so that star counts and galaxies have a line. */
const GROW_MS = 22000

interface HomeRow {
  civ: number
  host: number
  slot: number
  ended: number
  countries: number
  cities: number
  wars: number
}

async function homes(page: Page): Promise<HomeRow[]> {
  const rows = (await hook<{ worlds: HomeRow[] }>(page, 'worlds')).worlds
  return rows.filter((r) => r.ended < 0 && r.countries >= 2).sort((a, b) => b.wars - a.wars || b.countries - a.countries)
}

/* The card on the side of the place itself, or of its people. */
async function sideOf(page: Page, side: 'place' | 'people'): Promise<void> {
  if (side === 'people') {
    await page.locator('#card-tab-civ').click()
  } else if (await shown(page, HERE)) {
    await page.locator(HERE).first().click()
  }
  await rest(page)
}

/* A home world with several countries, one at war where there is one. */
export async function homeWorld(page: Page, side: 'place' | 'people' = 'place', at = 0): Promise<void> {
  await escapeAll(page)
  const pool = await homes(page)
  const row = pool[at]
  if (row === undefined) {
    throw new Error('no home world with two countries')
  }
  if (row.wars === 0) {
    sceneNotes.push('no home world at war')
  }
  await hook(page, 'selectWorld', row.host, row.slot)
  await settle(page, 2500)
  await sideOf(page, side)
}

/* A flag of the rail, picked as a player does. */
async function pickFlag(page: Page, k: number): Promise<void> {
  await escapeAll(page)
  await page.locator('.civ-row').nth(k).click()
  await rest(page, 2500)
}

const FLAGS = 6

/* Of the biggest peoples the one whose card has most to show: neighbours, a growth line, something going on. */
async function fullPeople(page: Page): Promise<void> {
  await runFast(page, GROW_MS)
  let best = { k: 0, score: -1 }
  for (let k = 0; k < FLAGS; k++) {
    await pickFlag(page, k)
    const score = await page.evaluate(() => {
      const seen = (s: string): boolean => [...document.querySelectorAll(s)].some((n) => n.getClientRects().length > 0)
      const met = document.querySelectorAll('.card-civ-rel .is-other').length
      return Math.min(met, 4) + (seen('.card-civ-spark') ? 4 : 0) + (seen('.card-civ-head .civ-badge:not(.is-calm)') ? 1 : 0)
    })
    if (score > best.score) {
      best = { k, score }
    }
  }
  if (best.score < 6) {
    sceneNotes.push('civ: no big people has both neighbours and a growth line')
  }
  await pickFlag(page, best.k)
}

/* Watching a people whose star count moved in the stage it is in, so that the line is there to see. */
async function watchGrowing(page: Page): Promise<void> {
  await runFast(page, GROW_MS)
  for (let k = 0; k < FLAGS; k++) {
    await pickFlag(page, k)
    await press(page, 'w', 2500)
    if (await page.evaluate(() => / to /.test(document.querySelector('.watch-area')?.getAttribute('data-tip') ?? ''))) {
      await stopClock(page)
      await rest(page)
      return
    }
    await page.locator('.watch-stop').click()
  }
  throw new Error('no big people gained or lost stars')
}

/* Watching the people of a home world, whose pace is slow. */
async function watchHome(page: Page, at = 0): Promise<void> {
  await homeWorld(page, 'people', at)
  await press(page, 'w', 2500)
  await rest(page)
}

/* The look back window on the moment with the most countries. */
async function busiestLook(page: Page): Promise<void> {
  const chips = page.locator('.look-back-chip')
  const count = await chips.count()
  let best = { at: -1, countries: -1 }
  for (let k = 0; k < count; k++) {
    await chips.nth(k).click()
    await settle(page, 250)
    const countries = Number(await page.locator('.look-back .world-num').first().textContent())
    if (countries > best.countries) {
      best = { at: k, countries }
    }
  }
  if (best.at >= 0) {
    await chips.nth(best.at).click()
  }
}

async function lookBack(page: Page): Promise<void> {
  const pool = await homes(page)
  for (let k = 0; k < Math.min(5, pool.length); k++) {
    await watchHome(page, k)
    const looks = page.locator('.watch-seg.is-look')
    const count = await looks.count()
    if (count >= 2 && (await page.locator('.watch-world-icon').count()) >= 3) {
      await looks.nth(count - 2).click()
      await settle(page, 1200)
      await busiestLook(page)
      await rest(page, 1500)
      return
    }
  }
  throw new Error('no watched people with a story on its home world')
}

/* The first flag whose plate shows countries, pointed at; the codex under the rail keeps the list short. */
async function railPlate(page: Page): Promise<void> {
  await escapeAll(page)
  await press(page, 'y', 900)
  const rows = page.locator('.civ-row')
  for (let k = 0; k < FLAGS; k++) {
    await rows.nth(k).hover()
    await settle(page, 700)
    if (await shown(page, '.rail-plate-count:nth-of-type(5)')) {
      return
    }
  }
  throw new Error('no flag in view has countries on its plate')
}

async function railNews(page: Page): Promise<void> {
  await escapeAll(page)
  if (!(await shown(page, '.codex'))) {
    await press(page, 'y', 900)
  }
  await runClock(page)
  await page.waitForFunction("[...document.querySelectorAll('.civ-news')].some((n) => n.getClientRects().length > 0)", undefined, { timeout: 60000 })
  await stopClock(page)
  await rest(page)
}

const foldRail = async (page: Page, folded: boolean): Promise<void> => {
  if ((await shown(page, '.civ-rows-box')) === folded) {
    await page.locator('.civ-rail-fold').click()
    await settle(page, 300)
  }
}

/* The top line, the rail folded to its head, and the counts that drop down beside it: one crop for both pictures. */
const topCrop = async (page: Page): Promise<Box> => {
  await page.locator('.hud-top').hover()
  await settle(page, 300)
  return unionCrop(page, ['.hud', '.civ-rail', '.hud-counts'])
}

/* A question comes up: the leap of the people of the home world shown, staged in the worker's frames. */
async function question(page: Page): Promise<void> {
  const row = (await homes(page))[0]
  if (row === undefined) {
    throw new Error('no home world to ask')
  }
  await askNow(page, [[row.civ, TP.leap, row.civ, 38]])
  await runClock(page)
  await hook(page, 'setYears', 0.25)
  await settle(page, 1500)
  await stopClock(page)
  await rest(page)
  if (!(await shown(page, '.ask-card'))) {
    throw new Error('no question came')
  }
}

export const CIV_SCENES: readonly Scene[] = [
  {
    img: 'hud',
    guide: 'hud',
    windows: ['.hud', '.civ-rail'],
    setup: async (page) => {
      await escapeAll(page)
      await foldRail(page, true)
      await rest(page)
    },
    crop: async (page) => {
      const crop = await topCrop(page)
      await rest(page)
      return crop
    },
  },
  {
    img: 'hud-open',
    guide: 'hud',
    steps: ['focus'],
    windows: ['.hud', '.civ-rail'],
    setup: async (page) => {
      await homeWorld(page)
      await foldRail(page, true)
    },
    crop: topCrop,
    marks: async (page, crop) => ({ focus: await markOn(page, crop, ['.hud-counts']) }),
  },
  {
    img: 'dock',
    guide: 'dock',
    running: true,
    setup: async (page) => {
      await escapeAll(page)
      await runClock(page)
      await rest(page, 1500)
    },
  },
  {
    img: 'dock-watch',
    guide: 'dock',
    steps: ['theirs'],
    running: true,
    setup: async (page) => {
      await watchHome(page)
      await runClock(page)
      await rest(page, 2500)
    },
  },
  {
    img: 'rail',
    guide: 'rail',
    setup: async (page) => {
      await foldRail(page, false)
      await railPlate(page)
    },
    crop: (page) => unionCrop(page, ['.civ-rail', '.rail-plate']),
  },
  {
    img: 'rail-news',
    guide: 'rail',
    steps: ['news'],
    setup: async (page) => {
      await foldRail(page, false)
      await railNews(page)
    },
    crop: (page) => unionCrop(page, ['.civ-rail', '.civ-news']),
  },
  { img: 'home', guide: 'home', setup: (page) => homeWorld(page) },
  {
    img: 'home-cities',
    guide: 'home',
    steps: ['cities'],
    setup: async (page) => {
      await homeWorld(page)
      await page.locator('.world-view[data-view="cities"]').click()
      await rest(page, 2500)
    },
    marks: async (page, crop) => ({ cities: await markOn(page, crop, ['.card-portrait']) }),
  },
  { img: 'civ', guide: 'civ', setup: fullPeople },
  {
    img: 'civ-more',
    guide: 'civ',
    steps: ['turns'],
    windows: ['.card', '.card-more'],
    setup: async (page) => {
      await fullPeople(page)
      await page.locator('.card-more-toggle').click()
      await rest(page)
    },
    crop: (page) => unionCrop(page, ['.card', '.card-more']),
    marks: async (page, crop) => ({ turns: await markOn(page, crop, ['.card-more .card-civ-turns']) }),
  },
  { img: 'watch', guide: 'watch', setup: watchGrowing },
  {
    img: 'past',
    guide: 'past',
    windows: ['.life-card', '.look-back'],
    setup: lookBack,
    crop: (page) => unionCrop(page, ['.life-card', '.look-back']),
  },
  { img: 'ask', guide: 'ask', setup: question },
]
