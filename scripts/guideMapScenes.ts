import type { Page } from 'playwright-core'
import { Kind } from '../src/sim/bodies'
import { decodePng } from './guidePng'
import { escapeAll, hook, press, sceneNotes, settle } from './guidePage'
import type { Box, Scene } from './guideScenes'

/* The map guide's pictures (LB-124 guides): the civilisations view staged on the crowded capital's galaxy, with each step's highlight found on the map's own pixels or banners, and the pips step centred on a settled star in shared ground, with the clock paused first so the star is still under its highlight when the picture is taken. */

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

/* Where the pips step's star was drawn, noted by its scene's setup for its crop and highlight. */
let pipAt = { x: 640, y: 400 }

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

/* How strongly a run of row (or column) brightnesses repeats as stripes: the share of the cell's variance between lines, times how much lines half a period apart differ more than lines a period apart. Textures repeat every 2 or 4 art pixels (6 or 12 px); a dither, a plain fill or a region's edge scores near 0. */
function stripes(lines: readonly number[], spread: number): number {
  const mean = lines.reduce((sum, v) => sum + v, 0) / lines.length
  const between = lines.reduce((sum, v) => sum + (v - mean) ** 2, 0) / lines.length
  let best = 0
  for (const period of [6, 12]) {
    let half = 0
    let whole = 0
    for (let k = 0; k + period < lines.length; k++) {
      half += Math.abs(lines[k] - lines[k + period / 2])
      whole += Math.abs(lines[k] - lines[k + period])
    }
    best = Math.max(best, spread < 0.004 || half === 0 ? 0 : (between / spread) * Math.max(0, (half - whole) / half))
  }
  return best
}

const TEXTURE_MIN = 0.25

/* On the map's own pixels, banners hidden: held land laid in a texture (a same-hue twin) or, when no twin is in view, the most solid colour; and the cell most filled with grey checker (shared ground; a grey disc is a dust cloud, so the grey must flicker along a row). */
async function landMarks(page: Page, crop: Box): Promise<{ land: Box | null; shared: Box | null }> {
  const bare = await page.addStyleTag({ content: '.civ-banners, .galaxy-label, .system-label { visibility: hidden !important; }' })
  const { w, h, rgb } = decodePng(await page.screenshot({ clip: { x: crop.x, y: crop.y, width: crop.w, height: crop.h }, scale: 'css' }))
  await bare.evaluate((node) => (node as HTMLElement).remove())
  const cell = 48
  const area = cell * cell
  let texture = { score: 0, box: null as Box | null }
  let solid = { score: 0, box: null as Box | null }
  let shared = { score: Number.NEGATIVE_INFINITY, box: null as Box | null }
  for (let y0 = 0; y0 + cell <= h; y0 += cell / 4) {
    for (let x0 = 0; x0 + cell <= w; x0 += cell / 4) {
      const val = new Float64Array(area)
      let vivid = 0
      let grey = 0
      for (let y = 0; y < cell; y++) {
        for (let x = 0; x < cell; x++) {
          const c = rgb[(y0 + y) * w + x0 + x]
          const hi = Math.max((c >> 16) & 255, (c >> 8) & 255, c & 255)
          const lo = Math.min((c >> 16) & 255, (c >> 8) & 255, c & 255)
          vivid += hi > 60 && hi - lo > 50 ? 1 : 0
          grey += hi > 70 && hi - lo < 28 ? 1 : 0
          val[y * cell + x] = hi / 255
        }
      }
      const mean = val.reduce((sum, v) => sum + v, 0) / area
      const spread = val.reduce((sum, v) => sum + (v - mean) ** 2, 0) / area
      const rows = Array.from({ length: cell }, (_, y) => val.subarray(y * cell, y * cell + cell).reduce((sum, v) => sum + v, 0) / cell)
      const cols = Array.from({ length: cell }, (_, x) => rows.reduce((sum, _r, y) => sum + val[y * cell + x], 0) / cell)
      const box = { x: x0, y: y0, w: cell, h: cell }
      const held = vivid / area > 0.3 && grey / area < 0.05
      const lined = held ? Math.max(stripes(rows, spread), stripes(cols, spread)) : 0
      if (lined > texture.score) {
        texture = { score: lined, box }
      }
      if (held && vivid / area > solid.score) {
        solid = { score: vivid / area, box }
      }
      let flicker = 0
      for (let k = 0; k + 3 < area; k++) {
        flicker += k % cell < cell - 3 ? Math.abs(val[k] - val[k + 3]) : 0
      }
      const mixed = vivid / area < 0.1 ? (grey / area) * (flicker / area) : 0
      if (mixed > shared.score) {
        shared = { score: mixed, box }
      }
    }
  }
  if (texture.score < TEXTURE_MIN) {
    sceneNotes.push('map.land: no textured twin in view; the highlight is on plain held land')
  }
  return { land: texture.score >= TEXTURE_MIN ? texture.box : solid.box, shared: shared.box }
}

/* A banner of a kind wholly inside the crop, padded like a step's highlight (a placed banner also takes its anchor below): the one nearest the middle, or for an edge banner the one nearest the crop's edge. */
async function bannerIn(page: Page, crop: Box, selector: string, below: number, edge = false): Promise<Box | null> {
  const r = await page.evaluate(([c, s, room, outer]) => {
    const fits = [...document.querySelectorAll(s)]
      .map((node) => node.getBoundingClientRect())
      .filter((b) => b.width > 0 && b.left > c.x + 6 && b.right < c.x + c.w - 6 && b.top > c.y + 6 && b.bottom < c.y + c.h - 6 - room)
    const gap = (b: DOMRect): number => Math.min(b.left - c.x, c.x + c.w - b.right, b.top - c.y, c.y + c.h - b.bottom)
    const best = fits.sort((a, b) => (outer ? gap(a) - gap(b) : gap(b) - gap(a)))[0]
    return best === undefined ? null : { x: best.left, y: best.top, w: best.width, h: best.height }
  }, [crop, selector, below, edge] as const)
  return r === null ? null : { x: Math.round(r.x - 4 - crop.x), y: Math.round(r.y - 4 - crop.y), w: Math.round(r.w + 8), h: Math.round(r.h + 8 + below) }
}

const STARRY = new Set<number>([Kind.Star, Kind.WhiteDwarf, Kind.NeutronStar])

/* A settled star near the crowded capital that is not a capital, preferably in shared ground (its nearest settled star is another people's): its pip is what the pips step points at. Lights are matched to their bodies by position. */
async function pipStar(page: Page): Promise<number> {
  const capital = await capitalStar(page)
  const places = await hook<{ civ: number[]; x: number[]; y: number[] } | null>(page, 'civPlaces')
  const bodies = (await hook<{ id: number; kind: number; x: number; y: number }[]>(page, 'bodies')).filter((b) => STARRY.has(b.kind))
  const layer = await hook<{ capitals: { host: number }[] } | null>(page, 'civLayer')
  const capitals = new Set((layer?.capitals ?? []).map((c) => c.host))
  const at = bodies.find((b) => b.id === capital)
  if (places === null || at === undefined) {
    throw new Error('no settled stars')
  }
  const lights = places.x.map((x, k) => ({ x, y: places.y[k], civ: places.civ[k] }))
  const foreign = (p: { x: number; y: number; civ: number }): boolean => {
    const next = lights.filter((o) => o !== p).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0]
    return next !== undefined && next.civ !== p.civ
  }
  const picks = lights
    .filter((p) => Math.hypot(p.x - at.x, p.y - at.y) < 1500)
    .map((p) => ({ p, body: bodies.find((b) => Math.hypot(b.x - p.x, b.y - p.y) < 3) }))
    .filter((q) => q.body !== undefined && !capitals.has(q.body.id))
    .map((q) => ({ id: q.body?.id ?? -1, mixed: foreign(q.p), d: Math.hypot(q.p.x - at.x, q.p.y - at.y) }))
    .sort((a, b) => Number(b.mixed) - Number(a.mixed) || a.d - b.d)
  if (picks.length === 0) {
    throw new Error('no settled star besides the capitals')
  }
  if (!picks[0].mixed) {
    sceneNotes.push('map.pips: no settled star in shared ground near the capital; the pip is on held land')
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
      await mapAt(page, 2.5)
    },
    crop: async (page) => {
      const rail = await page.evaluate(() => document.querySelector('.civ-rail')?.getBoundingClientRect().top ?? 124)
      return { x: 6, y: Math.max(0, Math.round(rail) - 10), w: 560, h: 236 }
    },
  },
  {
    img: 'map',
    guide: 'map',
    steps: ['land', 'shared', 'banner', 'edge'],
    canvas: true,
    hide: '.hud, .controls, .card',
    setup: async (page) => {
      await mapAt(page, 2.5)
    },
    crop: () => Promise.resolve({ x: 312, y: 0, w: 968, h: 800 }),
    marks: async (page, crop) => ({ ...(await landMarks(page, crop)), banner: await bannerIn(page, crop, '.civ-banner:not(.is-edge)', 22), edge: await bannerIn(page, crop, '.civ-banner.is-edge', 0, true) }),
  },
  {
    img: 'map-close',
    guide: 'map',
    steps: ['pips'],
    canvas: true,
    hide: '.civ-rail, .hud, .controls, .card, .civ-banners',
    setup: async (page) => {
      await mapAt(page, 6)
      const star = await pipStar(page)
      if ((await page.locator('[data-action="pause"]').getAttribute('aria-label')) === 'Pause') {
        await press(page, 'Space', 300)
      }
      await hook(page, 'camView', star, 6, 0, 0)
      await settle(page, 1500)
      pipAt = await screenOf(page, star)
    },
    crop: () => Promise.resolve(around(pipAt, 480, 320)),
    marks: (_page, crop) => Promise.resolve({ pips: { x: Math.round(pipAt.x - 14 - crop.x), y: Math.round(pipAt.y - 14 - crop.y), w: 28, h: 28 } }),
  },
]
