import type { Page } from 'playwright-core'
import { Kind } from '../src/sim/bodies'
import type { GuideId } from '../src/ui/guides'
import { decodePng } from './guidePng'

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

async function settle(page: Page, ms = 900): Promise<void> {
  await sleep(ms)
  await frames(page, 4)
}

async function escapeAll(page: Page): Promise<void> {
  for (let k = 0; k < 4; k++) {
    await page.keyboard.press('Escape')
    await sleep(120)
  }
}

async function shown(page: Page, selector: string): Promise<boolean> {
  return page.evaluate((s) => [...document.querySelectorAll(s)].some((n) => n.getClientRects().length > 0), selector)
}

async function press(page: Page, key: string, wait = 700): Promise<void> {
  await page.keyboard.press(key)
  await settle(page, wait)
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

/* The capital with the most other capitals near it: the crowded galaxy, where the map has the most to show. */
async function capitalStar(page: Page): Promise<number> {
  const layer = await hook<{ capitals: { host: number; x: number; y: number }[] } | null>(page, 'civLayer')
  const caps = layer?.capitals ?? []
  const near = (c: { x: number; y: number }): number => caps.filter((o) => Math.hypot(o.x - c.x, o.y - c.y) < 1500).length
  const best = [...caps].sort((a, b) => near(b) - near(a))[0]
  if (best === undefined) {
    throw new Error('no civilisation capital')
  }
  return best.host
}

async function screenOf(page: Page, starId: number): Promise<{ x: number; y: number }> {
  return hook(page, 'camDrawn', { starId, planetIndex: null, moonIndex: null })
}

function around(at: { x: number; y: number }, w: number, h: number): Box {
  return { x: Math.round(Math.min(1280 - w, Math.max(0, at.x - w / 2))), y: Math.round(Math.min(800 - h, Math.max(0, at.y - h / 2))), w, h }
}

async function mapAt(page: Page, zoom: number): Promise<void> {
  await escapeAll(page)
  await hook(page, 'camView', await capitalStar(page), zoom, 0, 0)
  await settle(page, 1500)
  if ((await page.locator('.civ-view-btn').getAttribute('aria-pressed')) !== 'true') {
    await press(page, 'v', 1200)
  }
}

/* On the map's own pixels: the cell with the most solid civ colour (held land) and the one with the most grey stripes (shared ground). */
async function landMarks(page: Page, crop: Box): Promise<{ land: Box | null; shared: Box | null }> {
  const { w, h, rgb } = decodePng(await page.screenshot({ clip: { x: crop.x, y: crop.y, width: crop.w, height: crop.h }, scale: 'css' }))
  const cell = 56
  let land: { score: number; box: Box } | null = null
  let shared: { score: number; box: Box } | null = null
  for (let y0 = 0; y0 + cell <= h; y0 += cell / 2) {
    for (let x0 = 0; x0 + cell <= w; x0 += cell / 2) {
      let grey = 0
      let vivid = 0
      for (let y = y0; y < y0 + cell; y++) {
        for (let x = x0; x < x0 + cell; x++) {
          const c = rgb[y * w + x]
          const r = (c >> 16) & 255
          const g = (c >> 8) & 255
          const b = c & 255
          const hi = Math.max(r, g, b)
          const lo = Math.min(r, g, b)
          if (hi > 70 && hi - lo < 28) {
            grey++
          } else if (hi > 90 && hi - lo > 70) {
            vivid++
          }
        }
      }
      const box = { x: x0, y: y0, w: cell, h: cell }
      const area = cell * cell
      const landScore = vivid / area - grey / area
      const sharedScore = grey / area - vivid / area
      if (land === null || landScore > land.score) {
        land = { score: landScore, box }
      }
      if (shared === null || sharedScore > shared.score) {
        shared = { score: sharedScore, box }
      }
    }
  }
  return { land: land?.box ?? null, shared: shared?.box ?? null }
}

async function bannerMark(page: Page, crop: Box): Promise<Box | null> {
  const r = await page.evaluate((c) => {
    for (const node of document.querySelectorAll('.civ-banner:not(.is-edge)')) {
      const b = node.getBoundingClientRect()
      if (b.width > 0 && b.left > c.x + 40 && b.right < c.x + c.w - 40 && b.top > c.y + 40 && b.bottom < c.y + c.h - 60) {
        return { x: b.left, y: b.top, w: b.width, h: b.height }
      }
    }
    return null
  }, crop)
  return r === null ? null : { x: Math.round(r.x - 4 - crop.x), y: Math.round(r.y - 4 - crop.y), w: Math.round(r.w + 8), h: Math.round(r.h + 30) }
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
      await civWorld(page, 'main')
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
      const list = await hook<{ id: number }[]>(page, 'galaxies')
      await hook(page, 'selectGalaxy', list[0].id)
      await settle(page, 1500)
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
      await press(page, 'w', 6000)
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
  {
    img: 'map',
    guide: 'map',
    steps: ['view', 'land', 'shared', 'banner', 'edge'],
    canvas: true,
    hide: '.hud, .controls, .card',
    setup: async (page) => {
      await mapAt(page, 2.5)
    },
    crop: () => Promise.resolve({ x: 312, y: 0, w: 968, h: 728 }),
    marks: async (page, crop) => ({ view: null, ...(await landMarks(page, crop)), banner: await bannerMark(page, crop) }),
  },
  {
    img: 'map-close',
    guide: 'map',
    steps: ['pips'],
    canvas: true,
    hide: '.civ-rail, .hud, .controls, .card, .civ-banners',
    setup: async (page) => {
      await mapAt(page, 6)
    },
    crop: async (page) => around(await screenOf(page, await capitalStar(page)), 480, 320),
    marks: async (page, crop) => {
      const at = await screenOf(page, await capitalStar(page))
      return { pips: { x: Math.round(at.x - 26 - crop.x), y: Math.round(at.y - 26 - crop.y), w: 52, h: 52 } }
    },
  },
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
