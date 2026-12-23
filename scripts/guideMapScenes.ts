import type { Page } from 'playwright-core'
import { ART_SCALE } from '../src/config'
import { Kind } from '../src/sim/bodies'
import { decodePng } from './guidePng'
import { escapeAll, hook, press, sceneNotes, settle, stopClock } from './guidePage'
import type { Box, Scene } from './guideScene.types'

/* The map guide's pictures (LB-124 guides): the civilisations view staged on the crowded capital's galaxy, with each step's highlight found on the map's own pixels, lanes or banners, and the pick step centred on a settled star that is picked, with the clock paused first so that everything is still under its highlight when the picture is taken. */

/* World units: about half a view at the map's zoom. */
const NEAR = 300

/* World units from the crowd's middle to its edges, where it thins into open space: the views the map's picture tries, for one with a banner well inside it and another at the screen's edge. */
const EDGES = [
  { x: 110, y: 100 },
  { x: 60, y: 60 },
  { x: 0, y: 90 },
  { x: 90, y: 0 },
  { x: 110, y: -90 },
  { x: 0, y: -90 },
  { x: 0, y: 0 },
] as const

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

async function mapAt(page: Page, zoom: number, from = { x: 0, y: 0 }): Promise<void> {
  await escapeAll(page)
  await stopClock(page)
  await hook(page, 'camView', await capitalStar(page), zoom, from.x, from.y)
  await settle(page, 1500)
  if ((await page.locator('.civ-view-btn').getAttribute('aria-pressed')) !== 'true') {
    await press(page, 'v', 1200)
  }
}

const CELL = 96
const PANE = { darkest: 30, lightest: 110, colour: 0.35 }
const LAND_MIN = 0.5
/* A spot shows a border when a second hue has at least this much of its glass. */
const SECOND_HUE = 0.3
/* A spot nearly this full of glass is as good as the fullest, and the one nearest the middle is taken. */
const LAND_SLACK = 0.1
/* A light's head on the map's pixels: this bright, not as warm as a star, a few art pixels and no more, and this close to a lane. */
const LIGHT = { least: 170, warm: 40, smallest: 9, largest: 90, near: 6, cell: 96, edge: 6, starry: 120 }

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
  const spots: { share: number; off: number; box: Box }[] = []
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
      spots.push({ share, off: Math.hypot(x0 + CELL / 2 - w / 2, y0 + CELL / 2 - h / 2), box: { x: x0, y: y0, w: CELL, h: CELL } })
    }
  }
  const most = Math.max(0, ...spots.map((s) => s.share))
  if (most < LAND_MIN) {
    sceneNotes.push('map.land: little glass in view; the highlight is on the fullest spot')
  }
  return spots.filter((s) => s.share >= most - LAND_SLACK).sort((a, b) => a.off - b.off)[0]?.box ?? null
}

type Point = { x: number; y: number }

/* The middles of the small cool bright blobs of the map's pixels. */
function lightHeads({ w, h, rgb }: Pixels): Point[] {
  const lit = (k: number): boolean => {
    const [r, g, b] = [(rgb[k] >> 16) & 255, (rgb[k] >> 8) & 255, rgb[k] & 255]
    return Math.max(r, g, b) > LIGHT.least && r - b <= LIGHT.warm
  }
  const seen = new Uint8Array(w * h)
  const heads: Point[] = []
  for (let start = 0; start < w * h; start++) {
    if (seen[start] === 1 || !lit(start)) {
      continue
    }
    seen[start] = 1
    const queue = [start]
    for (let at = 0; at < queue.length; at++) {
      const x = queue[at] % w
      const y = Math.floor(queue[at] / w)
      for (let ny = Math.max(0, y - 1); ny <= Math.min(h - 1, y + 1); ny++) {
        for (let nx = Math.max(0, x - 1); nx <= Math.min(w - 1, x + 1); nx++) {
          if (seen[ny * w + nx] === 0 && lit(ny * w + nx)) {
            seen[ny * w + nx] = 1
            queue.push(ny * w + nx)
          }
        }
      }
    }
    if (queue.length >= LIGHT.smallest && queue.length <= LIGHT.largest) {
      heads.push({ x: queue.reduce((sum, k) => sum + (k % w), 0) / queue.length, y: queue.reduce((sum, k) => sum + Math.floor(k / w), 0) / queue.length })
    }
  }
  return heads
}

function offLine(p: Point, a: Point, b: Point): number {
  const [dx, dy] = [b.x - a.x, b.y - a.y]
  const t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy)
}

/* How much of a box is as warm and bright as a star. */
function starPixels({ w, rgb }: Pixels, box: Box): number {
  let n = 0
  for (let k = 0; k < box.w * box.h; k++) {
    const c = rgb[(box.y + Math.floor(k / box.w)) * w + box.x + (k % box.w)]
    n += ((c >> 16) & 255) > LIGHT.least && ((c >> 16) & 255) - (c & 255) > LIGHT.warm ? 1 : 0
  }
  return n
}

/* The square with the most trade lights on it, over open space, well inside the crop and under no name. */
async function laneMark(page: Page, crop: Box, pixels: Pixels, names: readonly Box[]): Promise<Box | null> {
  const traffic = await hook<{ lanes: { places: Point[] }[] } | null>(page, 'civTraffic')
  const lanes = (traffic?.lanes ?? []).map((l) => l.places.map((p) => ({ x: p.x * ART_SCALE - crop.x, y: p.y * ART_SCALE - crop.y })))
  const lights = lightHeads(pixels).filter((p) => lanes.some((l) => l.some((b, k) => k > 0 && offLine(p, l[k - 1], b) <= LIGHT.near)))
  const size = LIGHT.cell
  const within = (box: Box): number => lights.filter((p) => p.x >= box.x + LIGHT.edge && p.x <= box.x + size - LIGHT.edge && p.y >= box.y + LIGHT.edge && p.y <= box.y + size - LIGHT.edge).length
  const boxes = lights
    .flatMap((p) => [-1, 0, 1].flatMap((i) => [-1, 0, 1].map((j) => ({ x: Math.round(p.x - size / 2 + (i * size) / 3), y: Math.round(p.y - size / 2 + (j * size) / 3), w: size, h: size }))))
    .filter((b) => b.x > 0 && b.y > 0 && b.x + size < pixels.w && b.y + size < pixels.h && !names.some((n) => n.x < b.x + size && n.x + n.w > b.x && n.y < b.y + size && n.y + n.h > b.y) && starPixels(pixels, b) <= LIGHT.starry)
    .map((box) => ({ box, count: within(box), off: Math.hypot(box.x + size / 2 - pixels.w / 2, box.y + size / 2 - pixels.h / 2) }))
    .sort((a, b) => b.count - a.count || a.off - b.off)
  return boxes[0]?.box ?? null
}

/* The crowns' two golds as the map paints them (MAP_INK.crown and crownDark). */
const GOLD = 0xffd27a
const DEEP_GOLD = 0xff9f43
/* A banner and its people's crown stand this close, in page pixels. */
const CROWN_NEAR = 45

const near = (c: number, ink: number): boolean => [16, 8, 0].every((s) => Math.abs(((c >> s) & 255) - ((ink >> s) & 255)) <= 4)

/* The boxes of the crowns on the map's pixels: both golds within a few art pixels. */
function crownsIn({ w, h, rgb }: Pixels): Box[] {
  const out: Box[] = []
  for (let k = 0; k < w * h; k++) {
    const [x, y] = [k % w, Math.floor(k / w)]
    if (!near(rgb[k], GOLD) || out.some((b) => x >= b.x - 3 && x <= b.x + b.w + 3 && y >= b.y - 3 && y <= b.y + b.h + 3)) {
      continue
    }
    const xs: number[] = []
    const ys: number[] = []
    let deep = false
    for (let ny = y; ny < Math.min(h, y + 18); ny++) {
      for (let nx = Math.max(0, x - 15); nx < Math.min(w, x + 18); nx++) {
        const c = rgb[ny * w + nx]
        if (near(c, GOLD) || near(c, DEEP_GOLD)) {
          deep ||= near(c, DEEP_GOLD)
          xs.push(nx)
          ys.push(ny)
        }
      }
    }
    if (deep) {
      const box = { x: Math.min(...xs), y: Math.min(...ys), w: 0, h: 0 }
      out.push({ ...box, w: Math.max(...xs) - box.x + 1, h: Math.max(...ys) - box.y + 1 })
    }
  }
  return out
}

/* A banner and the crown by it, both wholly inside the crop: the pair nearest the middle. */
async function crownedBanner(page: Page, crop: Box, pixels: Pixels): Promise<Box | null> {
  const banners = (await namesIn(page, crop)).filter((b) => b.w > 0 && b.x > 6 && b.y > 6 && b.x + b.w < crop.w - 6 && b.y + b.h < crop.h - 6)
  const marked = new Set(await page.evaluate(() => [...document.querySelectorAll('.civ-banner:not(.is-edge)')].map((n) => Math.round(n.getBoundingClientRect().x))))
  const pairs = banners
    .filter((b) => marked.has(Math.round(b.x + crop.x)))
    .flatMap((b) => crownsIn(pixels).map((c) => ({ b, c, apart: Math.hypot(Math.max(0, b.x - c.x - c.w, c.x - b.x - b.w), Math.max(0, b.y - c.y - c.h, c.y - b.y - b.h)) })))
    .filter((q) => q.apart <= CROWN_NEAR)
    .sort((p, q) => Math.hypot(p.b.x - crop.w / 2, p.b.y - crop.h / 2) - Math.hypot(q.b.x - crop.w / 2, q.b.y - crop.h / 2) || p.apart - q.apart)
  if (pairs.length === 0) {
    return null
  }
  const { b, c } = pairs[0]
  const x = Math.min(b.x, c.x) - 4
  const y = Math.min(b.y, c.y) - 4
  return { x: Math.round(x), y: Math.round(y), w: Math.round(Math.max(b.x + b.w, c.x + c.w) + 4 - x), h: Math.round(Math.max(b.y + b.h, c.y + c.h) + 4 - y) }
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

/* The names over the map. */
const ON_MAP = ['.civ-banners', '.galaxy-label', '.system-label'] as const

const MAP_CROP: Box = { x: 312, y: 0, w: 968, h: 800 }

export const MAP_SCENES: readonly Scene[] = [
  {
    img: 'map-view',
    guide: 'map',
    steps: ['view'],
    canvas: true,
    windows: ['.civ-rail', ...ON_MAP],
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
    windows: ON_MAP,
    setup: async (page) => {
      for (const from of EDGES) {
        await mapAt(page, MAP_ZOOM, from)
        const inside = await bannerIn(page, MAP_CROP, '.civ-banner:not(.is-edge)', 22)
        if (inside !== null && (await bannerIn(page, MAP_CROP, '.civ-banner.is-edge', 0, true)) !== null) {
          return
        }
      }
    },
    crop: () => Promise.resolve(MAP_CROP),
    marks: async (page, crop) => {
      const bare = await bareMap(page, crop)
      const names = await namesIn(page, crop)
      return { land: landMark(bare, names), traffic: await laneMark(page, crop, bare, names), banner: (await crownedBanner(page, crop, bare)) ?? (await bannerIn(page, crop, '.civ-banner:not(.is-edge)', 22)), edge: await bannerIn(page, crop, '.civ-banner.is-edge', 0, true) }
    },
  },
  {
    img: 'map-close',
    guide: 'map',
    steps: ['pick'],
    canvas: true,
    windows: ['.galaxy-label', '.system-label'],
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
