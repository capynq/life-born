import type { Page } from 'playwright-core'
import { Kind } from '../src/sim/bodies'
import type { GuideId } from '../src/ui/guides'
import { MAP_SCENES } from './guideMapScenes'
import { escapeAll, hook, press, runClock, sceneNotes, settle, shown } from './guidePage'

export { hook, sleep } from './guidePage'
export { viewOff } from './guideMapScenes'

/* The window states the guide pictures are taken in (LB-124 guides), for scripts/guideShots.ts. Each scene brings the game into one state through keys, clicks and window.__lifeborn hooks, then names the picture, the guide steps it serves, and the window to crop (or a crop of its own, for the map). */

export type Box = { x: number; y: number; w: number; h: number }

export interface Scene {
  img: string
  guide: GuideId
  /* Step names this picture serves; all of the guide's steps not served by another scene when absent. */
  steps?: readonly string[]
  setup(page: Page): Promise<void>
  /* The crop when it is not the guide's window. */
  crop?(page: Page): Promise<Box>
  /* Highlights for steps whose part has no element (canvas marks). */
  marks?(page: Page, crop: Box): Promise<Record<string, Box | null>>
  /* Keep the map canvas visible. */
  canvas?: boolean
  /* A taller page for a window that scrolls at 800 px. */
  tall?: boolean
  /* Windows hidden for the picture, where a neighbour overlaps this one's edge. */
  hide?: string
}

/* The picture of the place the card shows, in its row of pictures: a click opens its own side. */
const HERE = ".card-system [aria-current='true']"

/* J flies to each civilisation's capital in turn, biggest first: a star for a people among the stars, a world for one that stayed home. */
async function civPlace(page: Page, world: boolean, needs: string | null): Promise<void> {
  await escapeAll(page)
  for (let k = 0; k < 20; k++) {
    await press(page, 'j', 3000)
    const onWorld = await page.evaluate(() => document.querySelector(".card-system .strip-slot[aria-current='true']") !== null)
    const has = needs === null || (await page.evaluate((s) => (document.querySelector(s)?.childElementCount ?? 0) > 0, needs))
    if ((await shown(page, '#card-tab-civ')) && (!world || onWorld) && has) {
      return
    }
  }
  if (needs !== null) {
    sceneNotes.push(`no civilisation's place has ${needs}; the picture shows one without`)
    return civPlace(page, world, null)
  }
  throw new Error(world ? 'no civilisation on a world' : 'no civilisation')
}

async function civWorld(page: Page, tab: 'main' | 'civ', world = true, needs: string | null = null): Promise<void> {
  await civPlace(page, world, needs)
  if (tab === 'main') {
    await page.locator(HERE).first().click()
  } else {
    await page.locator('#card-tab-civ').click()
  }
  await page.mouse.move(640, 790)
  await settle(page)
}

/* A world with life that no civilisation calls home, picked from the life rows, so the card shows its ladder: the highest rung first, a neighbour world for the orbit strip when one is found. */
async function lifeWorld(page: Page): Promise<void> {
  await escapeAll(page)
  const rows = await hook<{ hostId: number; slot: number; rung: number }[]>(page, 'life')
  const civs = await hook<{ civs: Record<string, number>[] }>(page, 'civs')
  const homes = new Set(civs.civs.flatMap((c) => [`${c.homeHost}:${c.slot}`, `${c.seatHost}:${c.seatSlot}`, `${c.lostHost}:${c.lostSlot}`]))
  const pool = rows.filter((r) => r.rung >= 1 && r.rung < 7 && !homes.has(`${r.hostId}:${r.slot}`)).sort((a, b) => b.rung - a.rung)
  let fallback: { hostId: number; slot: number } | null = null
  for (const row of pool.slice(0, 30)) {
    if (!(await hook<boolean>(page, 'selectWorld', row.hostId, row.slot))) {
      continue
    }
    await settle(page, 1200)
    if (!(await shown(page, '.card-portrait'))) {
      await press(page, 'Escape', 1200)
    }
    if (!(await shown(page, '.card-ladder')) || !(await shown(page, '.card-portrait'))) {
      continue
    }
    if (await page.evaluate(() => (document.querySelector('.card .strip')?.childElementCount ?? 0) > 1)) {
      return
    }
    fallback = row
  }
  if (fallback === null) {
    throw new Error('no living world that is not a civilisation home')
  }
  await hook(page, 'selectWorld', fallback.hostId, fallback.slot)
  await settle(page, 1200)
  sceneNotes.push('no living world has a neighbour on its orbit strip; the picture shows one without')
}

/* The hand's preview open on the world shown (LB-8): sparks granted through the dev hook, then the first power the sim allows here, comet first. */
async function openHand(page: Page): Promise<void> {
  await hook(page, 'handGrant', 12)
  await settle(page, 2500)
  const world = await hook<{ verdicts: Record<string, { refusal: number } | null> } | null>(page, 'handWorld')
  const key = ['comet', 'warmer', 'cooler', 'shield'].find((k) => world?.verdicts[k]?.refusal === 0) ?? 'shield'
  await hook(page, 'handPreview', key)
  await page.waitForFunction("[...document.querySelectorAll('.hand-preview')].some((n) => n.getClientRects().length > 0 && n.querySelector('.hand-pics, .hand-lines')?.childElementCount)", undefined, { timeout: 20000 })
  await settle(page)
}

/* A home world with several countries, at war when one is: the most countries first. Wars last decades, so each pick is watched (the clock slows to its people's pace) until the card's own war picture shows, then paused on it. */
async function homeWorld(page: Page): Promise<void> {
  await escapeAll(page)
  const rows = (await hook<{ worlds: Record<string, number>[] }>(page, 'worlds')).worlds
  const pool = rows.filter((r) => r.ended < 0 && r.countries >= 2).sort((a, b) => b.wars - a.wars || b.countries - a.countries)
  const war = '.world-bar:not([hidden]) .world-war:not([hidden])'
  const mainTab = async (): Promise<void> => {
    await settle(page, 600)
    if (await shown(page, HERE)) {
      await page.locator(HERE).first().click()
    }
  }
  for (const row of pool.slice(0, 3)) {
    if (!(await hook<boolean>(page, 'selectWorld', row.host, row.slot))) {
      continue
    }
    await mainTab()
    await press(page, 'w', 600)
    await mainTab()
    const atWar = await page
      .waitForFunction(`[...document.querySelectorAll(${JSON.stringify(war)})].some((n) => n.getClientRects().length > 0)`, undefined, { timeout: 40000, polling: 'raf' })
      .then(() => true)
      .catch(() => false)
    if (atWar) {
      if ((await page.locator('[data-action="pause"]').getAttribute('aria-label')) === 'Pause') {
        await page.keyboard.press('Space')
      }
      await page.mouse.move(640, 790)
      await settle(page, 2500)
      return
    }
    await escapeAll(page)
  }
  for (const row of pool.slice(0, 12)) {
    if (!(await hook<boolean>(page, 'selectWorld', row.host, row.slot))) {
      continue
    }
    await mainTab()
    await settle(page, 2500)
    const countries = await page.evaluate(() => {
      const node = [...document.querySelectorAll('.world-bar .world-count:first-child')].find((n) => n.getClientRects().length > 0)
      return Number(node?.querySelector('.world-num')?.textContent ?? 0)
    })
    if (countries >= 2) {
      sceneNotes.push('no home world at war; the picture shows one with several countries')
      return
    }
  }
  sceneNotes.push('no home world with two countries; the picture shows any')
  await civWorld(page, 'main', true, '.world-bar:not([hidden]) .world-counts:not([hidden]) .world-count:first-child:not([hidden])')
  await settle(page, 2500)
}

/* The page notes star counts only as they change, so the clock runs a while before the watch. */
const GROW_MS = 45000

/* Watching a people whose star count moved in its current stage, so the strip's line is there to see. */
async function watchGrowing(page: Page): Promise<void> {
  await escapeAll(page)
  await runClock(page)
  await hook(page, 'setYears', 180e6)
  await settle(page, GROW_MS)
  await hook(page, 'setYears', 2.8e6)
  for (let k = 0; k < 6; k++) {
    await press(page, 'j', 3000)
    if (!(await shown(page, '#card-tab-civ'))) {
      continue
    }
    await page.locator('#card-tab-civ').click()
    await press(page, 'w', 3000)
    const drawn = await page
      .waitForFunction("/ to /.test(document.querySelector('.watch-area')?.getAttribute('data-tip') ?? '')", undefined, { timeout: 20000 })
      .then(() => true)
      .catch(() => false)
    if (drawn) {
      await settle(page)
      return
    }
    await page.locator('.watch-stop').click()
    await settle(page, 600)
  }
  sceneNotes.push('no watched people gained or lost stars in this stage; the strip has no line')
  await civWorld(page, 'civ', false)
  await press(page, 'w', 9000)
}

/* A single star with most of its planets left, that no people holds. */
async function plainStar(page: Page): Promise<void> {
  await escapeAll(page)
  const stars = (await hook<{ id: number; kind: number }[]>(page, 'bodies')).filter((b) => b.kind === Kind.Star)
  let best = { id: stars[0].id, planets: -1 }
  for (const star of stars.slice(0, 250)) {
    await hook(page, 'selectBody', star.id, false)
    await settle(page, 150)
    const planets = await page.evaluate(() => {
      const text = document.querySelector('.card')?.textContent ?? ''
      const held = /Light captured|Binary/.test(text) || [...document.querySelectorAll('#card-tab-civ')].some((n) => n.getClientRects().length > 0)
      const count = /Planets (\d+)(?: left of (\d+))?/.exec(text)
      return held || count === null ? -1 : Number(count[1])
    })
    if (planets > best.planets) {
      best = { id: star.id, planets }
    }
    if (planets >= 4) {
      break
    }
  }
  await hook(page, 'selectBody', best.id, false)
  await settle(page, 2000)
}

/* The mark's words fit inside the panel when it stands left of this, in percent. */
const LATE_LEFT = 70

/* The timeline with the late story marked: run at the fastest clock until star birth has peaked. */
async function lateTimeline(page: Page): Promise<void> {
  await press(page, 't', 1500)
  await runClock(page)
  await hook(page, 'setYears', 180e6)
  await page
    .waitForFunction("[...document.querySelectorAll('.calendar-late')].some((n) => n.getClientRects().length > 0)", undefined, { timeout: 240000 })
    .catch(() => sceneNotes.push('star birth has not peaked; the timeline has no late story mark'))
  await page
    .waitForFunction(`parseFloat(document.querySelector('.calendar-late')?.style.left ?? '0') < ${LATE_LEFT}`, undefined, { timeout: 90000 })
    .catch(() => sceneNotes.push('the late story mark is near the end of the strip, where its words are cut'))
  await hook(page, 'setYears', 2.8e6)
  await settle(page, 1500)
}

/* A real pointer click; where the element is covered, the click event is sent to it instead. */
async function tap(target: ReturnType<Page['locator']>): Promise<void> {
  await target.click({ timeout: 4000 }).catch(async () => {
    sceneNotes.push('a look back control could not take a pointer click; its click event was sent')
    await target.dispatchEvent('click')
  })
}

/* The look back window on the moment with the most countries. */
async function busiestLook(page: Page): Promise<void> {
  const chips = page.locator('.look-back-chip')
  const count = await chips.count()
  let best = { at: -1, countries: -1 }
  for (let i = 0; i < count; i++) {
    await tap(chips.nth(i))
    await settle(page, 300)
    const countries = Number(await page.locator('.look-back .world-num').first().textContent())
    if (countries > best.countries) {
      best = { at: i, countries }
    }
  }
  if (best.at >= 0) {
    await tap(chips.nth(best.at))
  }
}

/* Watching a people whose home world has a story (LB-124 W4b): J through the capitals on a world until the strip shows that world's pictures, then the look back window opened on an older stage. Its globe faces that moment's countries on its own. */
async function lookBack(page: Page): Promise<void> {
  for (let k = 0; k < 12; k++) {
    await civWorld(page, 'civ', true)
    await press(page, 'w', 6000)
    const ready = await page
      .waitForFunction("document.querySelector('.watch-world-icon') !== null && document.querySelector('.watch-seg.is-look') !== null", undefined, { timeout: 15000 })
      .then(() => true)
      .catch(() => false)
    if (ready) {
      const looks = page.locator('.watch-seg.is-look')
      const count = await looks.count()
      await tap(looks.nth(Math.max(0, count - 2)))
      await page.waitForFunction("[...document.querySelectorAll('.look-back')].some((n) => n.getClientRects().length > 0)", undefined, { timeout: 20000 })
      await busiestLook(page)
      await page.mouse.move(640, 790)
      await settle(page, 1200)
      return
    }
    await press(page, 'j', 300)
  }
  throw new Error('no watched people with a story on its home world')
}

async function unionBox(page: Page, selectors: readonly string[]): Promise<Box> {
  const box = await page.evaluate((list) => {
    const rects = list.flatMap((s) => [...document.querySelectorAll(s)].filter((n) => n.getClientRects().length > 0).map((n) => n.getBoundingClientRect()))
    const left = Math.min(...rects.map((r) => r.left))
    const top = Math.min(...rects.map((r) => r.top))
    return { x: left, y: top, w: Math.max(...rects.map((r) => r.right)) - left, h: Math.max(...rects.map((r) => r.bottom)) - top }
  }, selectors)
  return { x: box.x - 10, y: box.y - 10, w: box.w + 20, h: box.h + 20 }
}

/* The codex, cut just under it: the button that opens it starts a little lower, and a slice of it would show. */
const codexCrop = async (page: Page): Promise<Box> => {
  const box = await unionBox(page, ['.codex'])
  return { ...box, h: box.h - 6 }
}

async function selectKind(page: Page, kind: number): Promise<void> {
  await escapeAll(page)
  const bodies = await hook<{ id: number; kind: number }[]>(page, 'bodies')
  const pick = bodies.find((b) => b.kind === kind)
  if (pick === undefined) {
    throw new Error(`no body of kind ${kind}`)
  }
  await hook(page, 'selectBody', pick.id, false)
  await settle(page, 1200)
}

/* The galaxy whose card shows the most peoples on its share bar. */
async function sharedGalaxy(page: Page): Promise<void> {
  const list = await hook<{ id: number }[]>(page, 'galaxies')
  let best = { id: list[0].id, count: -1 }
  for (const g of list.slice(0, 8)) {
    await hook(page, 'selectGalaxy', g.id)
    await settle(page, 700)
    const count = await page.evaluate(() => document.querySelectorAll('.card .share-card .share-seg').length)
    if (count > best.count) {
      best = { id: g.id, count }
    }
  }
  await hook(page, 'selectGalaxy', best.id)
  await settle(page, 1500)
}

export const SCENES: readonly Scene[] = [
  {
    img: 'hud',
    guide: 'hud',
    setup: async (page) => {
      await civWorld(page, 'main')
    },
  },
  {
    img: 'dock',
    guide: 'dock',
    setup: async (page) => {
      await escapeAll(page)
      await settle(page)
    },
  },
  {
    img: 'rail',
    guide: 'rail',
    setup: async (page) => {
      await escapeAll(page)
      await runClock(page)
      await page
        .waitForFunction("[...document.querySelectorAll('.civ-news')].some((n) => n.getClientRects().length > 0)", undefined, { timeout: 90000 })
        .catch(() => sceneNotes.push('no people had news while the rail was shot'))
      await settle(page)
    },
  },
  {
    img: 'world',
    guide: 'world',
    setup: async (page) => {
      await lifeWorld(page)
      await settle(page, 1500)
    },
  },
  {
    img: 'home',
    guide: 'home',
    hide: '.life-card',
    setup: homeWorld,
  },
  {
    img: 'world-hand',
    guide: 'world',
    steps: ['preview'],
    setup: async (page) => {
      await civWorld(page, 'main')
      await openHand(page)
    },
  },
  {
    img: 'civ',
    guide: 'civ',
    setup: async (page) => {
      await civWorld(page, 'civ', false, '.card-civ-rel')
    },
  },
  {
    img: 'star',
    guide: 'star',
    setup: plainStar,
  },
  {
    img: 'galaxy',
    guide: 'galaxy',
    setup: async (page) => {
      await escapeAll(page)
      await sharedGalaxy(page)
    },
  },
  {
    img: 'hole',
    guide: 'hole',
    setup: async (page) => {
      await selectKind(page, Kind.BlackHole)
    },
  },
  {
    img: 'watch',
    guide: 'watch',
    setup: watchGrowing,
  },
  {
    img: 'dock-watch',
    guide: 'dock',
    steps: ['theirs'],
    setup: async () => {},
  },
  {
    img: 'past',
    guide: 'past',
    setup: lookBack,
    crop: (page) => unionBox(page, ['.life-card', '.look-back']),
  },
  {
    img: 'saved',
    guide: 'saved',
    hide: '.civ-rail',
    crop: codexCrop,
    setup: async (page) => {
      await escapeAll(page)
      await civWorld(page, 'main')
      if ((await page.locator('.card-bookmark').first().getAttribute('aria-pressed')) !== 'true') {
        await press(page, 'b', 500)
      }
      await escapeAll(page)
      await press(page, 'y', 1200)
    },
  },
  {
    img: 'story',
    guide: 'story',
    hide: '.civ-rail',
    crop: codexCrop,
    setup: async (page) => {
      await press(page, 'l', 1500)
    },
  },
  {
    img: 'timeline',
    guide: 'timeline',
    hide: '.civ-rail',
    crop: codexCrop,
    setup: lateTimeline,
  },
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
    },
  },
  {
    img: 'settings',
    guide: 'settings',
    tall: true,
    setup: async (page) => {
      await escapeAll(page)
      await press(page, ',', 900)
    },
  },
  ...MAP_SCENES,
  {
    img: 'ask',
    guide: 'ask',
    setup: async (page) => {
      if (!(await shown(page, '.ask-card'))) {
        throw new Error('no question is waiting')
      }
      await settle(page)
    },
  },
]
