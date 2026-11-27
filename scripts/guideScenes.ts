import type { Page } from 'playwright-core'
import { Kind } from '../src/sim/bodies'
import type { GuideId } from '../src/ui/guides'
import { MAP_SCENES } from './guideMapScenes'
import { escapeAll, hook, press, sceneNotes, settle, shown } from './guidePage'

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

/* J flies to each civilisation's capital in turn, biggest first: a star for a people among the stars, a world for one that stayed home. */
async function civPlace(page: Page, world: boolean, needs: string | null): Promise<void> {
  await escapeAll(page)
  for (let k = 0; k < 20; k++) {
    await press(page, 'j', 3000)
    const word = await page.evaluate(() => document.querySelector('#card-tab-main')?.textContent ?? '')
    const has = needs === null || (await page.evaluate((s) => (document.querySelector(s)?.childElementCount ?? 0) > 0, needs))
    if ((await shown(page, '#card-tab-civ')) && (!world || word === 'World') && has) {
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
    await page.locator('#card-tab-main').click()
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
    setup: async (page) => {
      await civWorld(page, 'main', true, '.world-bar:not([hidden]) .world-counts:not([hidden])')
      await settle(page, 2500)
    },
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
    setup: async (page) => {
      await civWorld(page, 'main')
      await page.locator('.back-link').click()
      await settle(page, 1500)
    },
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
    setup: async (page) => {
      await civWorld(page, 'civ', false)
      await press(page, 'w', 9000)
    },
    marks: async (page, crop): Promise<Record<string, Box | null>> => {
      if (await shown(page, '.watch-heirs')) {
        return {}
      }
      const words = await page.evaluate(() => {
        const b = [...document.querySelectorAll('.watch-words')].find((n) => n.getClientRects().length > 0)?.getBoundingClientRect()
        return b === undefined ? null : { x: b.left, y: b.top, w: b.width, h: b.height }
      })
      return { heirs: words === null ? null : { x: Math.round(words.x - 3 - crop.x), y: Math.round(words.y - 3 - crop.y), w: Math.round(words.w + 6), h: Math.round(words.h + 6) } }
    },
  },
  {
    img: 'dock-watch',
    guide: 'dock',
    steps: ['theirs'],
    setup: async () => {},
  },
  {
    img: 'saved',
    guide: 'saved',
    hide: '.civ-rail',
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
    setup: async (page) => {
      await press(page, 'l', 1500)
    },
  },
  {
    img: 'timeline',
    guide: 'timeline',
    hide: '.civ-rail',
    setup: async (page) => {
      await press(page, 't', 1500)
    },
  },
  {
    img: 'finder',
    guide: 'finder',
    setup: async (page) => {
      await escapeAll(page)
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
      if (!(await shown(page, '.ask-panel'))) {
        throw new Error('no question is waiting')
      }
      await settle(page)
    },
  },
]
