import { describe, expect, test } from 'bun:test'
import { WORLD_CITY_NAMES, WORLD_COUNTRY_NAMES, WORLD_REGION_COLUMNS, WORLD_WAR_NAMES } from '../src/features/worlds/frame'
import { cityWarOf } from '../src/app/citySurfaceWar'
import { liveWarOf } from '../src/app/worldLiveWar'
import { WorldWarBook } from '../src/app/worldWarBook'
import { drawCityWar, smokeColumns } from '../src/render/cityWar'
import { VIEW_H, VIEW_W } from '../src/render/closer/types'
import { countryHex } from '../src/render/worldInk'
import { buildWorldMap, countryNameOf, type WorldMap } from '../src/render/worldMap'
import { NO_WAR, pairFront, sweepOf, sweepOwner, sweptOwners, warPlace, type WarMark } from '../src/render/worldWar'
import { FADE_MS, MIN_SHOWN_MS, SWEEP_MS } from '../src/render/worldWar.constants'
import { battleCell, warBand, warEdge } from '../src/render/worldWarBand'
import { battleSprite, drawWarMarks, paintWarBand, type MarkPlace } from '../src/render/worldWarPaint'
import { paintWorld } from '../src/render/worldPaint'
import { pastWorldMap } from '../src/render/worldPast'
import { WORLD_MARK } from '../src/render/worldInk'
import { MARK } from '../src/systems/world/snapshot'
import type { MarkGrid, Projected } from '../src/render/worldMarks'
import { STAGE } from '../src/systems/civ/config'
import { advance } from '../src/systems/civ/loop'
import { buildWorld, classById } from '../src/systems/world/classes'
import { NONE, WORLD } from '../src/systems/world/config'
import { createRun } from '../src/systems/world/run'
import { advanceWorld } from '../src/systems/world/tick'
import type { Land } from '../src/systems/world/land'
import type { War, WorldState } from '../src/systems/world/types'

/* LB-133, a war you can see: the marks a war's rows make (live, a region taken, an end with nothing taken), the sweep as a pure function of the old owner, the new one, the cell's rank and the time, nothing drawn with no war, the city's smoke and enemy side, and the paint's cost. The maps come from the real model, one detail per step as the frame ships it. */
function table<T>(list: readonly T[], names: readonly (keyof T)[]): Float64Array {
  const out = new Float64Array(list.length * names.length)
  list.forEach((item, k) => names.forEach((name, i) => (out[k * names.length + i] = (item[name] as number | undefined) ?? -1)))
  return out
}

function mapOf(w: WorldState, land: Land): WorldMap {
  const regions = new Float64Array(WORLD.regions * WORLD_REGION_COLUMNS)
  for (let r = 0; r < WORLD.regions; r++) {
    regions.set([w.owner[r], w.culture[r], w.pop[r] ?? 0, w.devast[r] ?? 0, w.city[r], w.takenAt[r] ?? -1, w.sickAt[r] ?? -1, w.hungerAt[r] ?? -1], r * WORLD_REGION_COLUMNS)
  }
  return buildWorldMap({ civ: w.civ, seed: w.seed, era: w.era, stage: w.stage, regions, countries: table(w.countries, WORLD_COUNTRY_NAMES), cities: table(w.cities, WORLD_CITY_NAMES), wars: table(w.wars, WORLD_WAR_NAMES) }, land)
}

interface Seen {
  land: Land
  /* Consecutive maps around a take, around a war that ended with nothing taken, and one with a live war. */
  took: [WorldMap, WorldMap] | null
  quiet: [WorldMap, WorldMap] | null
  live: WorldMap | null
}

function watch(): Seen {
  const built = buildWorld(classById('temperate'), 1003)
  const run = createRun(3, built.land, built.kind.under)
  const seen: Seen = { land: built.land, took: null, quiet: null, live: null }
  let year = run.found
  let prev: WorldMap | null = null
  for (let guard = 0; guard < 60000 && (seen.took === null || seen.quiet === null); guard++) {
    const s = run.world
    if (s.stage === STAGE.ended || s.stage > STAGE.spacefaring) {
      break
    }
    year += s.stage === STAGE.rising ? 2000 : 25
    advance(run.civ, Math.floor(year))
    advanceWorld(run.world, run.land, Math.min(run.civ.civYear, year + 1), 1e6)
    if (s.stage === STAGE.rising) {
      continue
    }
    const map = mapOf(run.world, built.land)
    if (prev !== null) {
      const taken = built.land.habList.filter((r) => map.owner[r] !== prev!.owner[r] && map.takenAt[r] !== prev!.takenAt[r] && map.takenAt[r] >= 0)
      if (seen.took === null && taken.length === 1 && map.warList.length > 0) {
        seen.took = [prev, map]
      }
      const ended = prev.warList.filter((w) => w.push < 0 && !map.warList.some((x) => x.a === w.a && x.b === w.b && x.start === w.start))
      if (seen.quiet === null && ended.length > 0 && taken.length === 0) {
        seen.quiet = [prev, map]
      }
    }
    if (seen.live === null && map.warList.length > 0 && map.warList.some((w) => pairFront(map, w.a, w.b).length > 0)) {
      seen.live = map
    }
    prev = map
  }
  return seen
}

const seen = watch()

function gridOf(land: Land): MarkGrid {
  const n = land.cols * land.rows
  const cell = new Int32Array(n)
  for (let k = 0; k < n; k++) {
    cell[k] = k
  }
  return { stride: land.cols, index: new Uint8Array(n).fill(5), cell, lit: new Float32Array(n).fill(0.8), owner: new Uint8Array(n), x0: 0, y0: 0, x1: land.cols - 1, y1: land.rows - 1, phX: 0, phY: 0, emissive: null }
}

const flat = (land: Land) => (c: number, out: Projected): Projected => {
  out.x = c % land.cols
  out.y = Math.floor(c / land.cols)
  out.front = true
  out.lit = 0.8
  return out
}

const placeOf = (land: Land, over: Partial<MarkPlace> = {}): MarkPlace => ({ view: 'countries', radius: 60, cx: land.cols / 2, cy: land.rows / 2, flash: false, ...over })

describe('a war on the watched home world', () => {
  test('the model gives a live war, a take and a war that ended with nothing taken', () => {
    expect(seen.live).not.toBeNull()
    expect(seen.took).not.toBeNull()
    expect(seen.quiet).not.toBeNull()
  })

  test('a live war is marked at a region of its own front, bright as the newest', () => {
    const map = seen.live!
    const book = new WorldWarBook()
    book.feed(map, 0)
    const look = book.lookAt(10)
    expect(look.marks.length).toBeGreaterThan(0)
    const m = look.marks[0]
    const w = map.warList.find((x) => x.a === m.a && x.b === m.b)!
    expect(m.rank).toBe(0)
    expect(m.alpha).toBe(1)
    expect(w.fought).toBeGreaterThanOrEqual(0)
    expect(m.region).toBe(w.fought!)
    expect(m.fought).toBe(true)
    expect(m.cell).toBe(battleCell(map, w, w.fought!))
    expect(map.land.cellRegion[m.cell]).toBe(w.fought!)
    expect(pairFront(map, w.a, w.b)).toContain(m.region)
    expect(warPlace(map, w)).toBe(m.region)
  })

  /* The live map with its first war's row changed. */
  const rowed = (over: Partial<War>): { map: WorldMap; war: War } => {
    const map = seen.live!
    const war: War = { ...map.warList[0], ...over }
    return { map: { ...map, warList: [war] }, war }
  }
  const markOf = (map: WorldMap): WarMark => {
    const book = new WorldWarBook()
    book.feed(map, 0)
    return book.lookAt(1).marks[0]
  }

  test('the mark stands at the region fought over, on its edge with the enemy, not at the one last taken', () => {
    const w = seen.live!.warList[0]
    const front = pairFront(seen.live!, w.a, w.b)
    expect(front.length).toBeGreaterThan(1)
    const { map } = rowed({ push: front[0], fought: front[1] })
    const m = markOf(map)
    expect([m.region, m.fought]).toEqual([front[1], true])
    const enemy = map.owner[front[1]] === w.a ? w.b : w.a
    expect(warEdge(map, front[1], enemy)).toContain(m.cell)
  })

  test('the red stripes keep to a narrow band of the two sides beside the fighting, and leave most of both countries their own colour', () => {
    const all = [seen.live!, ...seen.took!, ...seen.quiet!]
    const byLand = all.flatMap((m) => m.land.habList.flatMap((r) => m.land.habList.map((q) => ({ m, r, a: m.owner[r], b: m.owner[q] }))))
      .filter((p) => p.a !== NONE && p.b !== NONE && p.a !== p.b)
      .map((p) => ({ ...p, edge: warEdge(p.m, p.r, p.b).length }))
      .sort((p, q) => q.edge - p.edge)[0]
    expect(byLand.edge).toBeGreaterThan(3)
    const w: War = { ...seen.live!.warList[0], a: byLand.a, b: byLand.b, fought: byLand.r }
    const map: WorldMap = { ...byLand.m, warList: [w], wars: new Set([w.a * 256 + w.b, w.b * 256 + w.a]) }
    const band = warBand(map).cells
    const inBand = [...band].flatMap((v, c) => (v === 1 ? [c] : []))
    expect(inBand.length).toBeGreaterThan(0)
    expect(inBand.every((c) => map.ownerCell[c] === w.a || map.ownerCell[c] === w.b)).toBe(true)
    const fronts = new Set(pairFront(map, w.a, w.b))
    const frontCells = map.land.cellRegion.reduce((n, r) => n + (fronts.has(r) ? 1 : 0), 0)
    expect(inBand.length).toBeLessThan(frontCells / 2)
    expect(warBand(map)).toBe(warBand(map))
    const g = gridOf(map.land)
    paintWorld(g, map, { view: 'countries', borders: true, coast: true, flash: false, terrain: null })
    const red = [...g.index].flatMap((v, c) => (v === WORLD_MARK.front ? [c] : []))
    const line = (c: number): boolean => [c + 1, c + map.land.cols].some((n) => map.ownerCell[n] !== map.ownerCell[c])
    expect(red.filter((c) => band[c] === 1 && !line(c)).length).toBeGreaterThan(0)
    expect(red.every((c) => band[c] === 1 || line(c))).toBe(true)
  })

  test('a past picture, which keeps no wars, stripes only the borders between its front regions', () => {
    const map = seen.live!
    const w = map.warList[0]
    const marks = new Uint8Array(WORLD.regions)
    for (const r of pairFront(map, w.a, w.b)) {
      marks[r] = MARK.front
    }
    const past = { year: 1, era: map.era, stage: map.stage, kind: 0, owner: map.owner, marks, towns: [] }
    const then = warBand(pastWorldMap(past, map))
    expect(then.any).toBe(true)
    expect([...then.cells].filter((v) => v === 1).length).toBeLessThan(map.land.cellRegion.reduce((n, r) => n + (marks[r] === MARK.front ? 1 : 0), 0))
    expect(warBand(pastWorldMap({ ...past, marks: new Uint8Array(WORLD.regions) }, map)).any).toBe(false)
  })

  test('the battle mark grows with the globe, is whole near the limb and has its own size for older wars', () => {
    const sizes = [10, 16, 40, 128].map((r) => battleSprite(r, 0).length)
    expect(sizes[0]).toBeLessThan(sizes[1])
    expect(sizes[1]).toBeLessThan(sizes[2])
    expect(sizes[2]).toBeLessThan(sizes[3])
    expect(battleSprite(128, 1).length).toBeLessThan(sizes[3])
    for (const r of [10, 16, 40, 128]) {
      const rows = battleSprite(r, 0)
      expect(rows.every((row) => row.length === rows.length)).toBe(true)
    }
    const map = seen.live!
    const n = 80
    const g: MarkGrid = { stride: n, index: new Uint8Array(n * n), cell: new Int32Array(n * n), lit: new Float32Array(n * n), owner: new Uint8Array(n * n), x0: 0, y0: 0, x1: n - 1, y1: n - 1, phX: 0, phY: 0, emissive: null }
    const limb = (_: number, out: Projected): Projected => Object.assign(out, { x: n - 1, y: n / 2, front: true, lit: 1 })
    drawWarMarks(g, { ...NO_WAR, marks: [markOf(map)] }, limb, placeOf(map.land, { radius: 40, cx: 40, cy: 40 }))
    const want = battleSprite(40, 0).join('').replaceAll('.', '').length
    expect(g.index.filter((v) => v !== 0).length).toBe(want)
  })

  test('a war that names no region (-1), or one neither side holds any more, stands where it did: its last taken region, else the middle of its front', () => {
    const w = seen.live!.warList[0]
    const front = pairFront(seen.live!, w.a, w.b)
    const taken = markOf(rowed({ push: front[0], fought: -1 }).map)
    expect([taken.region, taken.fought]).toEqual([front[0], false])
    const fresh = markOf(rowed({ push: -1, fought: -1 }).map)
    expect(front).toContain(fresh.region)
    expect(fresh.fought).toBe(false)
    const older = rowed({ push: -1 })
    delete older.war.fought
    expect(markOf(older.map).region).toBe(fresh.region)
    const lost = seen.live!.owner.findIndex((o) => o !== w.a && o !== w.b)
    expect(lost).toBeGreaterThanOrEqual(0)
    expect(markOf(rowed({ push: -1, fought: lost }).map).region).toBe(fresh.region)
  })

  test('the side that opened the war comes first; with none named (-1) the row order stands', () => {
    const { a, b } = seen.live!.warList[0]
    expect(markOf(rowed({ attacker: b }).map).sides).toEqual([b, a])
    expect(markOf(rowed({ attacker: a }).map).sides).toEqual([a, b])
    expect(markOf(rowed({ attacker: -1 }).map).sides).toEqual([a, b])
  })

  test('the strip\'s live mark names and colours the side that opened the war first, and its click turns the globe to the region fought over', () => {
    const { a, b } = seen.live!.warList[0]
    const front = pairFront(seen.live!, a, b)
    const live = (over: Partial<War>) => {
      const { map } = rowed(over)
      return { map, mark: liveWarOf(map, [markOf(map)], 90)! }
    }
    const { map, mark } = live({ attacker: b, fought: front[1], push: front[0] })
    expect(mark.region).toBe(front[1])
    expect(mark.icon.tip.startsWith(`${countryNameOf(map, b)} against ${countryNameOf(map, a)}`)).toBe(true)
    expect(mark.icon.pair).toEqual([countryHex(map.colour[b]), countryHex(map.colour[a])])
    const older = live({ attacker: -1, fought: -1, push: front[0] })
    expect(older.mark.region).toBe(front[0])
    expect(older.mark.icon.tip.startsWith(`${countryNameOf(map, a)} against ${countryNameOf(map, b)}`)).toBe(true)
    expect(liveWarOf(map, [], 90)).toBeNull()
    expect(liveWarOf(map, [{ ...markOf(map), alpha: 0.5 }], 90)).toBeNull()
  })

  test('a city is at the front only on the region fought over; with none named, on any region facing the enemy', () => {
    const w = seen.live!.warList[0]
    const front = pairFront(seen.live!, w.a, w.b)
    const at = (map: WorldMap): number[] => {
      const marks = [markOf(map)]
      return front.filter((r) => cityWarOf(map, r, marks) !== null)
    }
    expect(at(rowed({ fought: front[1] }).map)).toEqual([front[1]])
    expect(at(rowed({ fought: -1 }).map)).toEqual(front)
  })

  test('a taken region sweeps in from its old owner to its new one over SWEEP_MS, its town blinks, and the war keeps its mark', () => {
    const [before, after] = seen.took!
    const book = new WorldWarBook()
    book.feed(before, 0)
    book.feed(after, 1000)
    const start = book.lookAt(1000)
    expect(start.sweeps).toHaveLength(1)
    const sw = start.sweeps[0]
    expect(sw.from).toBe(before.owner[sw.region])
    expect(sw.to).toBe(after.owner[sw.region])
    const first = book.ownersOf(after, start)!
    expect([...sw.cells].every((c) => first[c] === sw.from || first[c] === sw.to)).toBe(true)
    const mid = book.lookAt(1000 + SWEEP_MS / 2)
    const half = book.ownersOf(after, mid)!
    const done = [...sw.cells].filter((c) => half[c] === sw.to).length
    expect(done).toBeGreaterThan(0)
    expect(book.lookAt(1000 + SWEEP_MS + 1).sweeps).toHaveLength(0)
    expect(book.ownersOf(after, book.lookAt(1000 + SWEEP_MS + 1))).toBeUndefined()
    expect(start.marks.length).toBeGreaterThan(0)
  })

  test('the sweep is a pure function of (before, after, rank, time)', () => {
    expect(sweepOwner(3, 7, 0.5, 0.49)).toBe(3)
    expect(sweepOwner(3, 7, 0.5, 0.5)).toBe(7)
    expect(sweepOwner(3, 7, 1, 1)).toBe(7)
    const [, after] = seen.took!
    const r = after.land.habList.find((k) => after.owner[k] !== NONE)!
    const a = sweepOf(after, r, 1, 2)
    const b = sweepOf(after, r, 1, 2)
    expect([...a.rank]).toEqual([...b.rank])
    expect([...a.rank].every((v) => v > 0 && v <= 1)).toBe(true)
    const out = new Uint8Array(after.ownerCell.length)
    expect(sweptOwners(after.ownerCell, [], out)).toBe(after.ownerCell)
    const end = sweptOwners(after.ownerCell, [{ ...a, progress: 1 }], out)
    expect([...a.cells].every((c) => end[c] === 2)).toBe(true)
    const start = sweptOwners(after.ownerCell, [{ ...a, progress: 0 }], out)
    expect([...a.cells].every((c) => start[c] === 1)).toBe(true)
  })

  test('a war that ends with nothing taken keeps its mark a moment, then fades it out', () => {
    const [before, after] = seen.quiet!
    const book = new WorldWarBook()
    book.feed(before, 0)
    const gone = before.warList.find((w) => w.push < 0 && !after.warList.some((x) => x.a === w.a && x.b === w.b && x.start === w.start))!
    book.feed(after, 100)
    const markOf = (t: number) => book.lookAt(t).marks.find((m) => m.a === gone.a && m.b === gone.b)
    expect(markOf(200)?.alpha).toBe(1)
    const fading = markOf(MIN_SHOWN_MS + FADE_MS / 2)
    expect(fading?.alpha).toBeGreaterThan(0)
    expect(fading?.alpha).toBeLessThan(1)
    expect(markOf(MIN_SHOWN_MS + FADE_MS + 1)).toBeUndefined()
  })

  test('with no war nothing is drawn and the look is the shared empty one', () => {
    const book = new WorldWarBook()
    const map = seen.took![0]
    const calm: WorldMap = { ...map, warList: [] }
    book.feed(calm, 0)
    const look = book.lookAt(1)
    expect(look).toBe(NO_WAR)
    const g = gridOf(map.land)
    const was = g.index.slice()
    paintWarBand(g, calm, look, 'cities', 60)
    drawWarMarks(g, look, flat(map.land), placeOf(map.land))
    expect([...g.index]).toEqual([...was])
  })

  test('older wars are dim and no more than the live ones are marked', () => {
    const map = seen.live!
    const book = new WorldWarBook()
    book.feed(map, 0)
    const look = book.lookAt(1)
    expect(look.marks.length).toBeLessThanOrEqual(WORLD.warsAlive)
    expect(look.marks.filter((m) => m.rank === 0)).toHaveLength(1)
  })

  test('a city on the front shows smoke by its devastation and the enemy on the side it holds', () => {
    const map = seen.live!
    const w = map.warList[0]
    const front = pairFront(map, w.a, w.b)
    const book = new WorldWarBook()
    book.feed(map, 0)
    const marks = book.lookAt(1).marks
    const war = front.map((r) => cityWarOf(map, r, marks)).find((x) => x !== null)
    expect(war).toBeDefined()
    expect(war!.side).not.toBeNull()
    const quiet = map.land.habList.find((r) => map.owner[r] !== NONE && !map.warList.some((x) => x.a === map.owner[r] || x.b === map.owner[r]))
    if (quiet !== undefined) {
      expect(cityWarOf(map, quiet, marks)).toBeNull()
    }
    expect(cityWarOf(map, front[0], [])).toBeNull()
    expect(smokeColumns(0)).toBeLessThan(smokeColumns(1))
    const rgba = new Uint8ClampedArray(VIEW_W * VIEW_H * 4).fill(100)
    drawCityWar(rgba, { ...war!, side: 'right', devast: 0.8 }, VIEW_W / 2, VIEW_H / 2, 1.3)
    const at = (x: number, y: number) => rgba[(y * VIEW_W + x) * 4]
    let leftSum = 0
    let rightSum = 0
    for (let y = 0; y < VIEW_H; y++) {
      leftSum += Math.abs(at(2, y) - 100)
      rightSum += Math.abs(at(VIEW_W - 3, y) - 100)
    }
    expect(rightSum).toBeGreaterThan(leftSum)
  })

  test('budget: the war layer on a 120 px globe grid stays well under a millisecond', () => {
    const [before, after] = seen.took!
    const book = new WorldWarBook()
    book.feed(before, 0)
    book.feed(after, 1)
    const look = book.lookAt(SWEEP_MS / 2)
    const g = gridOf(after.land)
    const project = flat(after.land)
    const t0 = performance.now()
    const n = 50
    for (let i = 0; i < n; i++) {
      book.ownersOf(after, look)
      paintWarBand(g, after, look, 'cities', 60)
      drawWarMarks(g, look, project, placeOf(after.land, { view: 'cities' }))
    }
    expect((performance.now() - t0) / n).toBeLessThan(1)
  })
})
