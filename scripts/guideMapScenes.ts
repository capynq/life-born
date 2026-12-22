import type { Page } from 'playwright-core'
import { ART_SCALE } from '../src/config'
import { Kind } from '../src/sim/bodies'
import { decodePng } from './guidePng'
import { escapeAll, hook, press, sceneNotes, settle } from './guidePage'
import type { Box, Scene } from './guideScenes'

/* The map guide's pictures (LB-124 guides): the civilisations view staged on the crowded capital's galaxy, with each step's highlight found on the map's own pixels, lanes or banners, and the pick step centred on a settled star that is picked, with the clock paused first so that everything is still under its highlight when the picture is taken. */

/* World units: about half a view at the map's zoom. */
const NEAR = 300

/* World units from the crowd's middle to its edge, where it thins into open space. */
const EDGE = { x: 110, y: 100 }

/* The capital with the most other capitals in view with it: the crowded galaxy, where the map has the most to show. */
async function capitalStar(page: Page): Promise<number> {
  const layer = await hook<{ capitals: { host: number; x: number; y: number }[] } | null>(page, 'civLayer')
  const caps = layer?.capitals ?? []
  const near = (c: { x: number; y: number }): number => caps.filter((o) => Math.hypot(o.x - c.x, o.y - c.y) < NEAR).length
  const best = [...caps].sort((a, b) => near(b) - near(a))[0]
  if (best === undefined) {
    throw new Error('no civilisation capital')
  }
  return best.host
}

async function screenOf(page: Page, starId: number): Promise<{ x: number; y: number }> {
  return hook(page, 'camDrawn', { starId, planetIndex: null, moonIndex: null })
}

const MAP_ZOOM = 1.3
const PICK_ZOOM = 2.5
/* Where the pick step's star was drawn, noted by its scene's setup for its crop and highlight. */
let pickAt = { x: 640, y: 400 }

function around(at: { x: number; y: number }, w: number, h: number): Box {
  return { x: Math.round(Math.min(1280 - w, Math.max(0, at.x - w / 2))), y: Math.round(Math.min(800 - h, Math.max(0, at.y - h / 2))), w, h }
}

/* The runner lets the clock go on again after each picture. */
async function stopClock(page: Page): Promise<void> {
  if ((await page.locator('[data-action="pause"]').getAttribute('aria-label')) === 'Pause') {
    await press(page, 'Space', 300)
  }
}

async function mapAt(page: Page, zoom: number, from = { x: 0, y: 0 }): Promise<void> {
  await escapeAll(page)
  await stopClock(page)
  await hook(page, 'camView', await capitalStar(page), zoom, from.x, from.y)
  await settle(page, 1500)
  if ((await page.locator('.civ-view-btn').getAttribute('aria-pressed')) !== 'true') {
    await press(page, 'v', 1200)
  }
}

const CELL = 48
const PANE = { darkest: 16, lightest: 110, colour: 0.35 }
const LAND_MIN = 0.5
/* A spot shows a border when a second hue has at least this much of its glass. */
const SECOND_HUE = 0.3
/* A lane's lights in a highlight: this bright, no more of them than this, hardly anything as warm as a star, and little glass, or they are a coast. */
const LIGHT = { least: 80, most: 260, warm: 40, stars: 12, glass: 300 }

type Pixels = ReturnType<typeof decodePng>

/* Where the names stand over the crop. */
async function namesIn(page: Page, crop: Box): Promise<Box[]> {
  const all = await page.evaluate(() => [...document.querySelectorAll('.civ-banner, .galaxy-label')].map((node) => node.getBoundingClientRect()).map((b) => ({ x: b.x, y: b.y, w: b.width, h: b.height })))
  return all.map((b) => ({ ...b, x: b.x - crop.x, y: b.y - crop.y }))
}

/* The crop as the map draws it, without the names over it. */
async function bareMap(page: Page, crop: Box): Promise<Pixels> {
  const bare = await page.addStyleTag({ content: '.civ-banners, .galaxy-label, .system-label { visibility: hidden !important; }' })
  const pixels = decodePng(await page.screenshot({ clip: { x: crop.x, y: crop.y, width: crop.w, height: crop.h }, scale: 'css' }))
  await bare.evaluate((node) => (node as HTMLElement).remove())
  return pixels
}

const isGlass = (r: number, g: number, b: number): boolean => {
  const hi = Math.max(r, g, b)
  return hi > PANE.darkest && hi < PANE.lightest && hi - Math.min(r, g, b) > PANE.colour * hi
}

/* Which sixth of the colour wheel a colour is in. */
function sixth(r: number, g: number, b: number): number {
  const hi = Math.max(r, g, b)
  const span = hi - Math.min(r, g, b)
  const turn = hi === r ? (g - b) / span : hi === g ? 2 + (b - r) / span : 4 + (r - g) / span
  return (Math.round(turn) + 6) % 6
}

/* The spot of the crop most filled with dark glass, on the border of two hues where there is one and under no name: on the map's own pixels, dark but clearly coloured. */
function landMark({ w, h, rgb }: Pixels, names: readonly Box[]): Box | null {
  let best = { share: 0, box: null as Box | null }
  for (let y0 = 0; y0 + CELL <= h; y0 += CELL / 4) {
    for (let x0 = 0; x0 + CELL <= w; x0 += CELL / 4) {
      if (names.some((b) => b.x < x0 + CELL && b.x + b.w > x0 && b.y < y0 + CELL && b.y + b.h > y0)) {
        continue
      }
      let glass = 0
      const hues = [0, 0, 0, 0, 0, 0]
      for (let y = 0; y < CELL; y++) {
        for (let x = 0; x < CELL; x++) {
          const c = rgb[(y0 + y) * w + x0 + x]
          const [r, g, b] = [(c >> 16) & 255, (c >> 8) & 255, c & 255]
          if (isGlass(r, g, b)) {
            glass++
            hues[sixth(r, g, b)]++
          }
        }
      }
      const share = glass / (CELL * CELL) + (hues.sort((p, q) => q - p)[1] > SECOND_HUE * glass ? 1 : 0)
      if (share > best.share) {
        best = { share, box: { x: x0, y: y0, w: CELL, h: CELL } }
      }
    }
  }
  if (best.share < LAND_MIN) {
    sceneNotes.push('map.land: little glass in view; the highlight is on the fullest spot')
  }
  return best.box
}

/* A place on a trade lane well inside the crop, where the most lights show over open space. */
async function laneMark(page: Page, crop: Box, { w, rgb }: Pixels): Promise<Box | null> {
  const traffic = await hook<{ lanes: { level: number; places: { x: number; y: number }[] }[] } | null>(page, 'civTraffic')
  const bright = (box: Box): number => {
    let n = 0
    let glass = 0
    let stars = 0
    for (let k = 0; k < CELL * CELL; k++) {
      const c = rgb[(box.y + Math.floor(k / CELL)) * w + box.x + (k % CELL)]
      const [r, g, b] = [(c >> 16) & 255, (c >> 8) & 255, c & 255]
      n += Math.max(r, g, b) > LIGHT.least ? 1 : 0
      glass += isGlass(r, g, b) ? 1 : 0
      stars += r > g && g > b && r - b > LIGHT.warm ? 1 : 0
    }
    return n > LIGHT.most || glass > LIGHT.glass || stars > LIGHT.stars ? 0 : n
  }
  const inside = (traffic?.lanes ?? [])
    .flatMap((l) => l.places)
    .map((p) => ({ x: Math.round(p.x * ART_SCALE - crop.x - CELL / 2), y: Math.round(p.y * ART_SCALE - crop.y - CELL / 2), w: CELL, h: CELL }))
    .filter((b) => b.x > 0 && b.y > 0 && b.x < crop.w - CELL && b.y < crop.h - CELL)
    .sort((a, b) => bright(b) - bright(a))
  return inside[0] ?? null
}

/* A banner of a kind wholly inside the crop, padded like a step's highlight (a placed banner also takes its anchor below): of those with the fewest others over them the one nearest the middle, or for an edge banner the one nearest the crop's edge. */
async function bannerIn(page: Page, crop: Box, selector: string, below: number, edge = false): Promise<Box | null> {
  const r = await page.evaluate(([c, s, room, outer]) => {
    const fits = [...document.querySelectorAll(s)]
      .map((node) => node.getBoundingClientRect())
      .filter((b) => b.width > 0 && b.left > c.x + 6 && b.right < c.x + c.w - 6 && b.top > c.y + 6 && b.bottom < c.y + c.h - 6 - room)
    const gap = (b: DOMRect): number => Math.min(b.left - c.x, c.x + c.w - b.right, b.top - c.y, c.y + c.h - b.bottom)
    const over = (b: DOMRect): number => fits.filter((o) => o.left < b.right + 4 && o.right > b.left - 4 && o.top < b.bottom + 4 + room && o.bottom > b.top - 4).length
    const best = fits.sort((a, b) => over(a) - over(b) || (outer ? gap(a) - gap(b) : gap(b) - gap(a)))[0]
    return best === undefined ? null : { x: best.left, y: best.top, w: best.width, h: best.height }
  }, [crop, selector, below, edge] as const)
  return r === null ? null : { x: Math.round(r.x - 4 - crop.x), y: Math.round(r.y - 4 - crop.y), w: Math.round(r.w + 8), h: Math.round(r.h + 8 + below) }
}

const STARRY = new Set<number>([Kind.Star, Kind.WhiteDwarf, Kind.NeutronStar])

/* World units round a picked star that its picture shows. */
const BESIDE = 30

/* A settled star near the crowded capital with stars of its own people and of another beside it: picking it shows one people lit among others. Lights are matched to their bodies by position. */
async function pickStar(page: Page): Promise<number> {
  const capital = await capitalStar(page)
  const places = await hook<{ civ: number[]; x: number[]; y: number[] } | null>(page, 'civPlaces')
  const bodies = (await hook<{ id: number; kind: number; x: number; y: number }[]>(page, 'bodies')).filter((b) => STARRY.has(b.kind))
  const at = bodies.find((b) => b.id === capital)
  if (places === null || at === undefined) {
    throw new Error('no settled stars')
  }
  const lights = places.x.map((x, k) => ({ x, y: places.y[k], civ: places.civ[k] }))
  /* How well its people's glass shows there: more of its own stars beside it, but some of another's too, and no crowd over it. */
  const shows = (p: { x: number; y: number; civ: number }): number => {
    const beside = lights.filter((o) => o !== p && Math.hypot(o.x - p.x, o.y - p.y) < BESIDE)
    const own = beside.filter((o) => o.civ === p.civ).length
    return Math.min(own, 3) + (own < beside.length ? 2 : 0) - Math.max(0, beside.length - 6)
  }
  const picks = lights
    .filter((p) => Math.hypot(p.x - at.x, p.y - at.y) < 1500)
    .map((p) => ({ p, body: bodies.find((b) => Math.hypot(b.x - p.x, b.y - p.y) < 3) }))
    .filter((q) => q.body !== undefined)
    .map((q) => ({ id: q.body?.id ?? -1, shows: shows(q.p), d: Math.hypot(q.p.x - at.x, q.p.y - at.y) }))
    .sort((a, b) => b.shows - a.shows || a.d - b.d)
  if (picks.length === 0) {
    throw new Error('no settled star')
  }
  return picks[0].id
}

/* The civilisations view off again, after the map's pictures. */
export async function viewOff(page: Page): Promise<void> {
  if ((await page.locator('.civ-view-btn').getAttribute('aria-pressed')) === 'true') {
    await press(page, 'v', 900)
  }
}

export const MAP_SCENES: readonly Scene[] = [
  {
    img: 'map-view',
    guide: 'map',
    steps: ['view'],
    canvas: true,
    hide: '.hud, .controls, .card',
    setup: async (page) => {
      await mapAt(page, MAP_ZOOM)
    },
    crop: async (page) => {
      const rail = await page.evaluate(() => document.querySelector('.civ-rail')?.getBoundingClientRect().top ?? 124)
      return { x: 6, y: Math.max(0, Math.round(rail) - 10), w: 560, h: 236 }
    },
  },
  {
    img: 'map',
    guide: 'map',
    steps: ['land', 'traffic', 'banner', 'edge'],
    canvas: true,
    hide: '.hud, .controls, .card',
    setup: async (page) => {
      await mapAt(page, MAP_ZOOM, EDGE)
    },
    crop: () => Promise.resolve({ x: 312, y: 0, w: 968, h: 800 }),
    marks: async (page, crop) => {
      const bare = await bareMap(page, crop)
      return { land: landMark(bare, await namesIn(page, crop)), traffic: await laneMark(page, crop, bare), banner: await bannerIn(page, crop, '.civ-banner:not(.is-edge)', 22), edge: await bannerIn(page, crop, '.civ-banner.is-edge', 0, true) }
    },
  },
  {
    img: 'map-close',
    guide: 'map',
    steps: ['pick'],
    canvas: true,
    hide: '.civ-rail, .hud, .controls, .card, .civ-banners',
    setup: async (page) => {
      await mapAt(page, PICK_ZOOM)
      const star = await pickStar(page)
      await hook(page, 'camView', star, PICK_ZOOM, 0, 0)
      await hook(page, 'selectBody', star, false)
      await settle(page, 1500)
      pickAt = await screenOf(page, star)
    },
    crop: () => Promise.resolve(around(pickAt, 480, 320)),
    marks: (_page, crop) => Promise.resolve({ pick: { x: Math.round(pickAt.x - 14 - crop.x), y: Math.round(pickAt.y - 14 - crop.y), w: 28, h: 28 } }),
  },
]
