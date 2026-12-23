import type { Page } from 'playwright-core'
import { Kind } from '../src/sim/bodies'
import { CIV_SCENES, homeWorld } from './guideCivScenes'
import { MAP_SCENES } from './guideMapScenes'
import { escapeAll, hook, press, rest, runClock, runFast, sceneNotes, settle, shown, stopClock, unionCrop } from './guidePage'
import type { Box, Scene } from './guideScene.types'

/* The window states the guide pictures are taken in (LB-124 guides), for scripts/guideShots.ts. Each scene brings the game into one state through keys, clicks and window.__lifeborn hooks, then names the picture, the guide steps it serves, and the window to crop (or a crop of its own). Here: worlds, stars, galaxies, black holes, the codex, the finder and the settings; peoples and the map have files of their own. */

interface BodyRow {
  id: number
  kind: number
  sysMask: number
  sysCut: number
  lambda: number
  jet: boolean
  z: number
}

interface PairRow {
  id: number
  stage: number
  mA: number
  mB: number
  regime: string
}

/* How long the clock runs so that a galaxy's star count has a line. */
const GROW_MS = 22000

/* A body's mask has a bit for every planet it has lost. */
const bitsOf = (mask: number): number => mask.toString(2).replaceAll('0', '').length
const lostOf = (b: BodyRow): number => bitsOf(b.sysMask & ~b.sysCut)

/* The planets the card still shows round its star; lost ones are crosses. */
async function slots(page: Page): Promise<number> {
  return page.evaluate(() => [...document.querySelectorAll('.card-system .strip-slot:not(.is-lost)')].filter((n) => n.getClientRects().length > 0).length)
}

/* A world with life that no civilisation calls home, so the card shows its ladder: the highest rung first, one with neighbour worlds when one is found. */
async function lifeWorld(page: Page): Promise<void> {
  await escapeAll(page)
  const rows = await hook<{ hostId: number; slot: number; rung: number }[]>(page, 'life')
  const civs = await hook<{ civs: Record<string, number>[] }>(page, 'civs')
  const homes = new Set(civs.civs.flatMap((c) => [`${c.homeHost}:${c.slot}`, `${c.seatHost}:${c.seatSlot}`, `${c.lostHost}:${c.lostSlot}`]))
  const pool = rows.filter((r) => r.rung >= 1 && r.rung < 7 && !homes.has(`${r.hostId}:${r.slot}`)).sort((a, b) => b.rung - a.rung)
  let best = { row: pool[0], worlds: 0 }
  for (const row of pool.slice(0, 14)) {
    if (!(await hook<boolean>(page, 'selectWorld', row.hostId, row.slot))) {
      continue
    }
    await settle(page, 700)
    const worlds = (await shown(page, '.card-ladder')) && (await shown(page, '.card-portrait')) ? await slots(page) : 0
    if (worlds > best.worlds) {
      best = { row, worlds }
    }
    if (worlds >= 4) {
      break
    }
  }
  if (best.worlds === 0) {
    throw new Error('no living world that is not a civilisation home')
  }
  await hook(page, 'selectWorld', best.row.hostId, best.row.slot)
  await rest(page, 2500)
}

/* The hand's preview open on the world shown (LB-8): sparks granted through the dev hook, then the first power the sim allows here, comet first. */
async function openHand(page: Page): Promise<void> {
  await hook(page, 'handGrant', 12)
  await settle(page, 2500)
  const world = await hook<{ verdicts: Record<string, { refusal: number } | null> } | null>(page, 'handWorld')
  const key = ['comet', 'warmer', 'cooler', 'shield'].find((k) => world?.verdicts[k]?.refusal === 0) ?? 'shield'
  await hook(page, 'handPreview', key)
  await page.waitForFunction("[...document.querySelectorAll('.hand-preview')].some((n) => n.getClientRects().length > 0 && n.querySelector('.hand-pics, .hand-lines')?.childElementCount)", undefined, { timeout: 15000 })
  await rest(page)
}

/* Of these stars the one whose card shows the most living planets, a star no people holds first. */
async function bestStar(page: Page, ids: readonly number[], ready: () => Promise<boolean>): Promise<number> {
  let best = { id: -1, score: 0 }
  for (const id of ids) {
    await hook(page, 'selectBody', id, false)
    await settle(page, 200)
    if (!(await ready())) {
      continue
    }
    const worlds = Math.min(6, await slots(page))
    const score = worlds === 0 ? 0 : worlds + ((await shown(page, '#card-tab-civ')) ? 0 : 3)
    if (score > best.score) {
      best = { id, score }
    }
    if (score >= 8) {
      break
    }
  }
  if (best.id < 0) {
    throw new Error('no such star with a planet left')
  }
  return best.id
}

const TRIES = 40

/* A single star with most of its planets left. */
async function plainStar(page: Page): Promise<void> {
  await escapeAll(page)
  const paired = new Set((await hook<PairRow[]>(page, 'pairs')).map((p) => p.id))
  const pool = (await hook<BodyRow[]>(page, 'bodies')).filter((b) => b.kind === Kind.Star && !paired.has(b.id)).sort((a, b) => lostOf(a) - lostOf(b))
  await hook(page, 'selectBody', await bestStar(page, pool.slice(0, TRIES).map((b) => b.id), () => Promise.resolve(true)), false)
  await rest(page, 2500)
}

/* Both stars of a pair still shining, one the greater, with planets left. */
async function doubleStar(page: Page): Promise<void> {
  await escapeAll(page)
  const lost = new Map((await hook<BodyRow[]>(page, 'bodies')).map((b) => [b.id, lostOf(b)]))
  const pool = (await hook<PairRow[]>(page, 'pairs')).filter((p) => p.stage === 1 && p.regime !== 'close' && p.mA > 1.4 * p.mB).sort((a, b) => (lost.get(a.id) ?? 0) - (lost.get(b.id) ?? 0) || b.mA - a.mA)
  await hook(page, 'selectBody', await bestStar(page, pool.slice(0, TRIES).map((p) => p.id), () => shown(page, '.sys-sun')), false)
  await rest(page, 2500)
}

/* The galaxy whose card shows the most peoples on its share bar. */
async function sharedGalaxy(page: Page): Promise<void> {
  const list = await hook<{ id: number }[]>(page, 'galaxies')
  let best = { id: list[0].id, count: -1 }
  for (const g of list.slice(0, 6)) {
    await hook(page, 'selectGalaxy', g.id)
    await settle(page, 700)
    const count = await page.evaluate(() => document.querySelectorAll('.card .share-card .share-seg').length)
    if (count > best.count) {
      best = { id: g.id, count }
    }
  }
  await hook(page, 'selectGalaxy', best.id)
  await rest(page, 2000)
}

/* The black hole that feeds the most, one with jets first. */
async function feedingHole(page: Page): Promise<void> {
  await escapeAll(page)
  const pick = (await hook<BodyRow[]>(page, 'bodies')).filter((b) => b.kind === Kind.BlackHole).sort((a, b) => Number(b.jet) - Number(a.jet) || b.lambda - a.lambda)[0]
  if (pick === undefined) {
    throw new Error('no black hole')
  }
  await hook(page, 'selectBody', pick.id, false)
  await rest(page, 2500)
}

/* The codex, cut just under it: the button that opens it starts a little lower, and a slice of it would show. */
const codexCrop = async (page: Page): Promise<Box> => {
  const box = await unionCrop(page, ['.codex'])
  return { ...box, h: box.h - 4 }
}

async function saveShown(page: Page): Promise<void> {
  if ((await shown(page, '.card-bookmark')) && (await page.locator('.card-bookmark').first().getAttribute('aria-pressed')) !== 'true') {
    await press(page, 'b', 400)
  }
}

/* A home world, a living world, a star and a black hole saved, so the list has some of each. */
async function savedList(page: Page): Promise<void> {
  for (const pick of [feedingHole, plainStar, lifeWorld, homeWorld]) {
    await pick(page)
    await saveShown(page)
  }
  await escapeAll(page)
  await press(page, 'y', 900)
  await rest(page)
}

/* How long the clock may run until the page sees that star birth has peaked. */
const PEAK_MS = 60000

/* The timeline of a universe whose star birth has peaked. */
async function lateTimeline(page: Page): Promise<void> {
  await escapeAll(page)
  await press(page, 't', 900)
  if (!(await shown(page, '.calendar-late'))) {
    await runClock(page)
    await hook(page, 'setYears', 180e6)
    await page.waitForFunction("document.querySelector('.calendar-late')?.getClientRects().length > 0", undefined, { timeout: PEAK_MS }).catch(() => undefined)
    await stopClock(page)
    await settle(page, 1200)
  }
  if (!(await shown(page, '.calendar-late'))) {
    sceneNotes.push('star birth has not peaked; the timeline has no late story mark')
  }
  await rest(page)
}

export const SCENES: readonly Scene[] = [
  ...CIV_SCENES,
  { img: 'world', guide: 'world', setup: lifeWorld },
  {
    img: 'world-hand',
    guide: 'world',
    steps: ['preview'],
    setup: async (page) => {
      await homeWorld(page)
      await openHand(page)
    },
  },
  { img: 'star', guide: 'star', setup: plainStar },
  { img: 'star-pair', guide: 'star', steps: ['pair'], setup: doubleStar },
  {
    img: 'galaxy',
    guide: 'galaxy',
    setup: async (page) => {
      await escapeAll(page)
      await runFast(page, GROW_MS)
      await sharedGalaxy(page)
    },
  },
  { img: 'hole', guide: 'hole', setup: feedingHole },
  { img: 'saved', guide: 'saved', crop: codexCrop, setup: savedList },
  {
    img: 'story',
    guide: 'story',
    crop: codexCrop,
    setup: async (page) => {
      await escapeAll(page)
      await press(page, 'l', 1500)
      await rest(page)
    },
  },
  { img: 'timeline', guide: 'timeline', crop: codexCrop, setup: lateTimeline },
  {
    img: 'finder',
    guide: 'finder',
    setup: async (page) => {
      await escapeAll(page)
      const list = await hook<{ id: number; stars: number }[]>(page, 'galaxies')
      const biggest = [...list].sort((a, b) => b.stars - a.stars)[0]
      if (biggest !== undefined) {
        await hook(page, 'selectGalaxy', biggest.id)
        await settle(page, 1200)
      }
      await press(page, 'g', 900)
      await rest(page)
    },
  },
  {
    img: 'settings',
    guide: 'settings',
    setup: async (page) => {
      await escapeAll(page)
      await press(page, ',', 900)
      await rest(page)
    },
  },
  ...MAP_SCENES,
]
