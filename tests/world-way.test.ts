import { beforeEach, describe, expect, test } from 'bun:test'
import { CloseGlobe } from '../src/render/closeGlobe'
import { drawCloser, prepareCloser } from '../src/render/closer/draw'
import { sampleCity } from '../src/render/closer/sample'
import { CAUSE, FAMILY, type CloserCity } from '../src/render/closer/types'
import { Framebuffer } from '../src/render/framebuffer'
import { PortraitSurface } from '../src/render/surfaceSlot'
import { pairOf } from '../src/render/way/battleWay'
import { LineWay } from '../src/render/way/lineWay'
import { LotWay } from '../src/render/way/lotWay'
import { FRAME_MOST_S, OUT_OF_SIGHT_S, RING_S, SCAR_FROM, WAY_LEAST_S, WAY_MOST_S } from '../src/render/way/way.constants'
import { wayClock } from '../src/render/way/wayClock'
import { WorldWay, type WorldLook } from '../src/render/way/worldWay'
import type { WorldPaintSource } from '../src/render/worldGlobe'
import { WORLD_MARK } from '../src/render/worldInk'
import type { WorldMap } from '../src/render/worldMap'
import { WorldPortraitLayer } from '../src/render/worldPortrait'
import type { WorldView } from '../src/render/worldPaint'
import { mainRoads } from '../src/render/worldRoads'
import type { WarMark } from '../src/render/worldWar'
import { warBand } from '../src/render/worldWarBand'
import { drawTownRings } from '../src/render/worldWarPaint'
import { planetSeed, representativeTempK, samplePlanet, type Surface } from '../src/surface'
import { NEUTRAL_LOOK } from '../src/surface/look'
import { ERA, NONE, PURPOSE } from '../src/systems/world/config'
import { worldHistory } from './helpers/worldHistory'

/* LB-142, the way from one state of a home world to the next, on the maps of a real world of the model. */
const maps = worldHistory(3, 50, 317)
const FPS = 60
const R = 120

let year = 0
let wall = 0
const frame = (dt = 1 / FPS, still = false, runs = true): void => {
  year += runs ? 1 : 0
  wall += dt
  wayClock.step(year, wall, still)
}

const changedCells = (a: ArrayLike<number>, b: ArrayLike<number>): number => Array.from(a).filter((v, i) => v !== b[i]).length

interface State {
  owners: Uint8Array
  band: Uint8Array
  solo: number
  devast: Float32Array
  towns: Map<number, string>
  roads: Map<string, number>
}

const townText = (t: { ruin: boolean; capital: boolean; era: number }): string => `${t.ruin}|${t.capital}|${t.era}`

function stateOf(map: WorldMap, look: WorldLook | null): State {
  return {
    owners: (look?.owners ?? map.ownerCell).slice(),
    band: (look?.band ?? warBand(map).cells).slice(),
    solo: look === null ? (map.alive === 1 ? map.ownerCell.length : 0) : look.solo.reduce((a, b) => a + b, 0),
    devast: (look?.devast ?? map.devast).slice(),
    towns: new Map((look?.towns ?? map.towns).map((t) => [t.id, townText(t)])),
    roads: new Map(look === null ? mainRoads(map).map((r) => [`${r.a}-${r.b}`, 1]) : [...look.roads].map((l) => [`${l.item.a}-${l.item.b}`, l.share])),
  }
}

beforeEach(() => frame(FRAME_MOST_S))

function settledAt(map: WorldMap): WorldWay {
  const way = new WorldWay()
  way.follow(map, R)
  expect(way.look()).toBeNull()
  return way
}

/* Runs a way for `seconds`, giving what it shows at each new picture. */
function run(way: WorldWay, map: WorldMap, seconds: number, each: (state: State, look: WorldLook | null) => void): void {
  let stamp = -1
  for (let k = 0; k < Math.ceil(seconds * FPS); k++) {
    frame()
    way.follow(map, R)
    if (way.pace.stamp !== stamp) {
      stamp = way.pace.stamp
      const look = way.look()
      each(stateOf(map, look), look)
    }
  }
}

describe('the way between two states of a home world', () => {
  test('goes only from what was to what is known, in small steps, and is done within a second', () => {
    let largest = 0
    for (let i = 1; i < maps.length; i++) {
      const [from, to] = [maps[i - 1], maps[i]]
      const way = settledAt(from)
      const start = stateOf(from, null)
      const end = stateOf(to, null)
      const total = changedCells(start.owners, end.owners)
      largest = Math.max(largest, total)
      let last = start
      run(way, to, WAY_MOST_S + 0.15, (now) => {
        for (const key of ['owners', 'band'] as const) {
          const all = changedCells(start[key], end[key])
          const step = changedCells(last[key], now[key])
          expect(step).toBeLessThanOrEqual(Math.ceil(all * 0.3) + 1)
          for (let c = 0; c < now[key].length; c++) {
            if (now[key][c] !== last[key][c] && now[key][c] !== end[key][c]) {
              throw new Error(`${key} of cell ${c} went to a value never known`)
            }
          }
        }
        now.devast.forEach((harm, r) => {
          const [low, high] = [last.devast[r], end.devast[r]].sort((a, b) => a - b)
          expect(harm).toBeGreaterThanOrEqual(low - 1e-6)
          expect(harm).toBeLessThanOrEqual(high + 1e-6)
        })
        for (const [id, text] of now.towns) {
          expect([last.towns.get(id), end.towns.get(id)]).toContain(text)
        }
        for (const [key, share] of now.roads) {
          const before = last.roads.get(key) ?? last.roads.get(key.split('-').reverse().join('-')) ?? 0
          expect(end.roads.has(key) || end.roads.has(key.split('-').reverse().join('-')) ? share - before : before - share).toBeGreaterThanOrEqual(-1e-9)
        }
        last = now
      })
      expect(way.look()?.towns ?? to.towns).toEqual(to.towns)
      expect(changedCells(last.owners, end.owners)).toBe(0)
      expect([...last.towns].sort()).toEqual([...end.towns].sort())
      expect(last.solo).toBe(end.solo)
      /* Only the ring round a town just taken stays a little longer. */
      run(way, to, RING_S, () => undefined)
      expect(way.look()).toBeNull()
    }
    expect(largest).toBeGreaterThan(1000)
  }, 60_000)

  test('towns that change together change one after another', () => {
    const i = maps.findIndex((map, k) => k > 0 && map.era !== maps[k - 1].era && map.living > 30)
    const way = settledAt(maps[i - 1])
    const goal = stateOf(maps[i], null).towns
    const left: number[] = []
    run(way, maps[i], WAY_MOST_S, (now) => left.push([...goal].filter(([id, text]) => now.towns.get(id) !== text).length))
    expect(left[0]).toBeGreaterThan(20)
    left.slice(1).forEach((n, k) => {
      expect(n).toBeLessThanOrEqual(left[k])
      expect(left[k] - n).toBeLessThanOrEqual(left[0] * 0.35)
    })
  })

  test('at a fast clock nothing trails what is known by more than a second', () => {
    const way = settledAt(maps[0])
    const wrongSince = new Float64Array(maps[0].ownerCell.length).fill(Infinity)
    let worst = 0
    for (let i = 1; i < maps.length; i++) {
      for (let k = 0; k < 6; k++) {
        frame()
        way.follow(maps[i], R)
      }
      const shown = way.look()?.owners ?? maps[i].ownerCell
      for (let c = 0; c < shown.length; c++) {
        wrongSince[c] = shown[c] === maps[i].ownerCell[c] ? Infinity : Math.min(wrongSince[c], wayClock.now)
        worst = Math.max(worst, wayClock.now - wrongSince[c])
      }
    }
    expect(worst).toBeGreaterThan(0)
    expect(worst).toBeLessThanOrEqual(WAY_MOST_S)
    run(way, maps[maps.length - 1], WAY_MOST_S + 0.1, () => undefined)
    expect(way.look()).toBeNull()
  })

  test('stands while the clock is paused, and goes on from there', () => {
    const way = settledAt(maps[0])
    for (let k = 0; k < 15; k++) {
      frame()
      way.follow(maps[100], R)
    }
    const { stamp } = way.pace
    const held = stateOf(maps[100], way.look())
    for (let k = 0; k < 300; k++) {
      frame(1 / FPS, false, false)
      way.follow(maps[100], R)
    }
    expect(way.pace.stamp).toBe(stamp)
    expect(stateOf(maps[100], way.look())).toEqual(held)
    expect(changedCells(held.owners, maps[100].ownerCell)).toBeGreaterThan(0)
    run(way, maps[100], WAY_MOST_S, () => undefined)
    expect(way.look()).toBeNull()
  })

  test('a state that lands while the clock stands is shown at once, and so is one that lands as it stops', () => {
    const paused = settledAt(maps[0])
    for (let k = 0; k < 30; k++) {
      frame(1 / FPS, false, false)
      paused.follow(maps[0], R)
    }
    paused.follow(maps[100], R)
    expect(paused.look()).toBeNull()
    const last = settledAt(maps[0])
    frame()
    last.follow(maps[100], R)
    expect(last.look()).not.toBeNull()
    for (let k = 0; k < 30; k++) {
      frame(1 / FPS, false, false)
      last.follow(maps[100], R)
    }
    expect(last.look()).toBeNull()
  })

  test('a page out of sight for a minute comes back to the state as it is, whether a change was under way or not', () => {
    for (const begun of [false, true]) {
      const way = settledAt(maps[0])
      if (begun) {
        frame()
        way.follow(maps[60], R)
        expect(way.look()).not.toBeNull()
      }
      const { now } = wayClock
      frame(60)
      expect(wayClock.now - now).toBeCloseTo(60, 6)
      way.follow(maps[100], R)
      expect(way.look()).toBeNull()
    }
  })

  test('a town a war has just taken wears a thinning ring, a sacked one another, at every such change of a real history', () => {
    const taken = { razed: 0, kept: 0 }
    const way = settledAt(maps[0])
    for (let i = 1; i < maps.length; i++) {
      const [from, to] = [maps[i - 1], maps[i]]
      const want = new Map<number, boolean>()
      for (const r of to.land.habList) {
        const town = from.towns.find((t) => t.region === r && !t.ruin)
        if (town !== undefined && from.owner[r] !== to.owner[r] && from.owner[r] !== NONE && to.owner[r] !== NONE && to.takenAt[r] >= 0 && from.takenAt[r] !== to.takenAt[r]) {
          want.set(town.cell, to.towns.find((t) => t.id === town.id)?.ruin ?? true)
        }
      }
      const seen = new Map<number, number>()
      run(way, to, WAY_MOST_S + RING_S + 0.1, (_, look) => {
        for (const ring of look?.rings ?? []) {
          expect(want.get(ring.cell)).toBe(ring.razed)
          expect(ring.alpha).toBeLessThan(seen.get(ring.cell) ?? 1.0001)
          seen.set(ring.cell, ring.alpha)
        }
      })
      expect([...seen.keys()].sort()).toEqual([...want.keys()].sort())
      want.forEach((razed) => taken[razed ? 'razed' : 'kept']++)
    }
    expect(taken.razed).toBeGreaterThan(0)
    expect(taken.kept).toBeGreaterThan(0)
  })

  test('a front reddens piece by piece as a war begins, and pales the same way when it ends', () => {
    const pairsOf = (map: WorldMap): number[] => [...map.wars].filter((pair) => pair >> 8 < (pair & 255))
    const cells = maps[0].ownerCell.length
    const redOf = (look: WorldLook, pair: number): number => {
      let red = 0
      for (let c = 0; c < cells; c++) {
        red += look.redAt(c, pair >> 8, pair & 255) ? 1 : 0
      }
      return red / cells
    }
    for (const begins of [true, false]) {
      const i = maps.findIndex((map, k) => k > 0 && (begins ? [maps[k - 1], map] : [map, maps[k - 1]]).map(pairsOf).reduce((was, now) => now.filter((pair) => !was.includes(pair))).length > 0)
      expect(i).toBeGreaterThan(0)
      const [without, withIt] = begins ? [maps[i - 1], maps[i]] : [maps[i], maps[i - 1]]
      const pair = pairsOf(withIt).find((q) => !pairsOf(without).includes(q)) as number
      const way = settledAt(maps[i - 1])
      const shares: number[] = []
      run(way, maps[i], WAY_MOST_S + RING_S + 0.1, (_, look) => {
        if (look !== null) {
          shares.push(redOf(look, pair))
        }
      })
      const grows = begins ? shares : shares.map((v) => 1 - v)
      expect(grows.some((v) => v > 0.1 && v < 0.9)).toBe(true)
      grows.slice(1).forEach((v, k) => {
        expect(v).toBeGreaterThanOrEqual(grows[k])
        expect(v - grows[k]).toBeLessThan(0.45)
      })
      expect(way.look() === null).toBe(true)
    }
  })

  test('is left out under reduced motion, on another record, and on a globe not drawn for a while', () => {
    const still = settledAt(maps[0])
    frame(1 / FPS, true)
    still.follow(maps[100], R)
    expect(still.look()).toBeNull()
    const other = settledAt(maps[0])
    frame()
    other.follow({ ...maps[100], rec: 99 }, R)
    expect(other.look()).toBeNull()
    const away = settledAt(maps[0])
    for (let t = 0; t <= OUT_OF_SIGHT_S; t += FRAME_MOST_S) {
      frame(FRAME_MOST_S)
    }
    frame()
    away.follow(maps[100], R)
    expect(away.look()).toBeNull()
  })

  test('a town that falls in ravaged land burns before it is a ruin', () => {
    const i = maps.findIndex((map, k) => k > 0 && map.towns.some((t) => t.ruin && map.devast[t.region] > SCAR_FROM && maps[k - 1].towns.some((was) => was.id === t.id && !was.ruin)))
    expect(i).toBeGreaterThan(0)
    const way = settledAt(maps[i - 1])
    const burning = new Set<number>()
    run(way, maps[i], WAY_MOST_S + RING_S + 0.1, (now, look) => {
      for (const id of look?.burning ?? []) {
        burning.add(id)
        expect(now.towns.get(id)?.startsWith('false')).toBe(true)
      }
    })
    expect(burning.size).toBeGreaterThan(0)
    expect(way.look()).toBeNull()
  })

  test('a road grows from a town already joined, and turns round where it is when it is wanted again', () => {
    const roads = new LineWay<{ a: number; b: number }>()
    roads.settle([{ a: 1, b: 2 }])
    roads.feed([{ a: 1, b: 2 }, { a: 4, b: 3 }, { a: 3, b: 2 }], 0, 1)
    roads.step(0.3)
    const shareOf = (a: number, b: number) => [...roads.shown].find((l) => l.item.a === a && l.item.b === b)
    expect(shareOf(3, 2)?.ahead).toBe(false)
    expect(shareOf(3, 2)?.share).toBeGreaterThan(shareOf(4, 3)?.share ?? 1)
    const half = shareOf(3, 2)?.share as number
    roads.feed([{ a: 1, b: 2 }], 0.3, 1)
    roads.step(0.35)
    expect(shareOf(3, 2)?.share).toBeLessThan(half)
    const left = shareOf(3, 2)?.share as number
    roads.feed([{ a: 2, b: 3 }, { a: 1, b: 2 }], 0.35, 1)
    roads.step(0.36)
    expect(shareOf(2, 3)?.ahead).toBe(true)
    expect(shareOf(2, 3)?.share).toBeGreaterThanOrEqual(left)
    roads.step(9)
    expect([...roads.shown].map((l) => l.share)).toEqual([1, 1])
    expect(roads.moving).toBe(false)
  })
})

describe('the pictures', () => {
  const slot = new PortraitSurface()
  slot.select(samplePlanet('temperate', planetSeed(101, 3)), 'temperate', 101, 3, representativeTempK('temperate'), 0.25, 0, { ...NEUTRAL_LOOK, life: 7 })
  const sourceOf = (map: WorldMap, view: WorldView): WorldPaintSource => ({ map, view })
  const spare = new Framebuffer(300, 300)
  const draw = (globe: CloseGlobe, map: WorldMap, view: WorldView, fb = new Framebuffer(300, 300)): Uint8Array => {
    globe.draw(fb, 150, 150, R, slot, { x: 0, y: 1 }, 0, { clouds: false, world: sourceOf(map, view) })
    return fb.pixels.slice()
  }

  test('a globe that went the whole way shows what a fresh one shows after a reload', () => {
    for (const view of ['countries', 'cities', 'natural'] as const) {
      const globe = new CloseGlobe()
      globe.settle(slot, R, { clouds: false, world: sourceOf(maps[100], view) })
      draw(globe, maps[100], view)
      const between = new Set<string>()
      for (let k = 0; k < FPS * 1.2; k++) {
        frame()
        between.add(Bun.hash(draw(globe, maps[190], view)).toString())
      }
      expect(between.size).toBeGreaterThan(4)
      /* Farmland is baked once the towns have rested. */
      for (let k = 0; k < 200; k++) {
        frame()
        draw(globe, maps[190], view)
      }
      const fresh = new CloseGlobe()
      fresh.settle(slot, R, { clouds: false, world: sourceOf(maps[190], view) })
      expect(changedCells(draw(globe, maps[190], view), draw(fresh, maps[190], view))).toBe(0)
    }
  })

  test('a globe that follows a real history map by map shows each as a fresh one does, once it has settled', () => {
    for (const view of ['countries', 'cities'] as const) {
      const globe = new CloseGlobe()
      globe.settle(slot, R, { clouds: false, world: sourceOf(maps[90], view) })
      for (let i = 91; i < 131; i++) {
        for (let k = 0; k < 260; k++) {
          frame()
          draw(globe, maps[i], view, spare)
        }
        const fresh = new CloseGlobe()
        fresh.settle(slot, R, { clouds: false, world: sourceOf(maps[i], view) })
        expect(changedCells(draw(globe, maps[i], view), draw(fresh, maps[i], view))).toBe(0)
      }
    }
  }, 60_000)

  test('older ruins that come with a late answer are drawn on a globe at rest, running or paused', () => {
    const base = maps[200]
    const earlier = base.land.habList.slice(0, 40).map((region, k) => ({ ...base.towns[0], id: -1 - k, cell: base.land.site[region], region, era: 2, ruin: true, capital: false }))
    const late: WorldMap = { ...base, version: base.version + 0.5, earlier }
    for (const runs of [true, false]) {
      const globe = new CloseGlobe()
      globe.settle(slot, R, { clouds: false, world: sourceOf(base, 'cities') })
      for (let k = 0; k < 200; k++) {
        frame(1 / FPS, false, runs)
        draw(globe, base, 'cities')
      }
      const before = draw(globe, base, 'cities')
      frame(1 / FPS, false, runs)
      const after = draw(globe, late, 'cities')
      const fresh = new CloseGlobe()
      fresh.settle(slot, R, { clouds: false, world: sourceOf(late, 'cities') })
      expect(changedCells(after, before)).toBeGreaterThan(0)
      expect(changedCells(after, draw(fresh, late, 'cities'))).toBe(0)
    }
  })

  test('the rings of a taken and of a sacked town are drawn in their own inks', () => {
    const i = maps.findIndex((map, k) => k > 0 && map.towns.some((t) => map.takenAt[t.region] >= 0 && map.takenAt[t.region] !== maps[k - 1].takenAt[t.region]))
    const at = { x: 20, y: 20, front: true, lit: 1 }
    for (const [razed, ink] of [[true, WORLD_MARK.front], [false, WORLD_MARK.town]] as const) {
      const n = 41 * 41
      const grid = { stride: 41, index: new Uint8Array(n), cell: new Int32Array(n), lit: new Float32Array(n), owner: new Uint8Array(n), x0: 0, y0: 0, x1: 40, y1: 40, phX: 0, phY: 0, emissive: new Float32Array(n * 3) }
      const inked = (alpha: number): number => {
        grid.index.fill(0)
        drawTownRings(grid, [{ cell: maps[i].towns[0].cell, razed, alpha }], (_, out) => Object.assign(out, at))
        expect([...new Set(grid.index)].filter((v) => v !== 0 && v !== ink)).toEqual([])
        return grid.index.filter((v) => v === ink).length
      }
      expect(inked(1)).toBeGreaterThan(inked(0.4))
      expect(inked(0.4)).toBeGreaterThan(0)
    }
  })

  test('a globe that left the screen lets its kept ground go, and is drawn the same when it is back', () => {
    const globe = new CloseGlobe()
    const kept = (): number => (globe.shaded as unknown as { index: Uint8Array }).index.length
    globe.settle(slot, R, { clouds: false, world: sourceOf(maps[100], 'cities') })
    const before = draw(globe, maps[100], 'cities')
    expect(kept()).toBeGreaterThan(0)
    globe.shaded.free()
    expect(kept()).toBe(0)
    globe.settle(slot, R, { clouds: false, world: sourceOf(maps[100], 'cities') })
    expect(changedCells(draw(globe, maps[100], 'cities'), before)).toBe(0)
  })

  test('a ground laid down again under changed views is the ground shaded anew', () => {
    const globe = new CloseGlobe()
    globe.settle(slot, R, { clouds: false, world: sourceOf(maps[100], 'natural') })
    for (const [k, view] of (['countries', 'cities', 'countries', 'natural', 'cities'] as const).entries()) {
      const map = { ...maps[k % 2 === 0 ? 100 : 190], rec: k }
      const fresh = new CloseGlobe()
      fresh.settle(slot, R, { clouds: false, world: sourceOf(map, view) })
      frame()
      draw(globe, map, view)
      for (let n = 0; n < 200 && view === 'natural'; n++) {
        frame()
        draw(globe, map, view)
      }
      globe.settle(slot, R, { clouds: false, world: sourceOf(map, view) })
      frame()
      expect(changedCells(draw(globe, map, view), draw(fresh, map, view))).toBe(0)
    }
  })

  test('a battle mark crosses the ground to where a war is fought next, stands under pause, and is there in time', () => {
    const map = maps[100]
    const { cols, rows } = map.land
    const [from, to] = [20 * cols + cols - 4, 24 * cols + 10]
    const markAt = (cell: number): WarMark => ({ a: 3, b: 5, sides: [3, 5], region: 0, cell, fought: true, rank: 0, alpha: 1 })
    const away = (a: number, b: number): number => Math.hypot(((((a - b) % cols) + cols * 1.5) % cols) - cols / 2, Math.floor(a / cols) - Math.floor(b / cols))
    const way = new WorldWay()
    way.follow(map, R, [markAt(from)])
    expect(way.look()).toBeNull()
    const cells: number[] = []
    let stood = 0
    for (let k = 0; k < WAY_LEAST_S * FPS + 4; k++) {
      frame()
      way.follow(map, R, [markAt(to)])
      const cell = way.look()?.battles.get(pairOf(3, 5))
      if (cell === undefined) {
        break
      }
      cells.push(cell)
      if (k === 15) {
        frame(1, false, false)
        way.follow(map, R, [markAt(to)])
        stood = away(way.look()!.battles.get(pairOf(3, 5))!, cell)
      }
    }
    expect(stood).toBe(0)
    expect(new Set(cells).size).toBeGreaterThan(6)
    expect(cells.every((cell, i) => cell >= 0 && cell < cols * rows && away(cell, i === 0 ? from : cells[i - 1]) < 2)).toBe(true)
    expect(away(cells[cells.length - 1], to)).toBeLessThan(1.5)
    expect(way.look()).toBeNull()
  })

  test('the card and the look-back show each state as it is', () => {
    const surface = slot.current as Surface
    const picture = (layer: WorldPortraitLayer, map: WorldMap): Uint8Array => {
      const fb = new Framebuffer(120, 120)
      layer.apply(fb, 60, 60, 50, surface, { rotation: 0, lightDir: { x: 0, y: 1 } }, sourceOf(map, 'countries'))
      return fb.pixels.slice()
    }
    const layer = new WorldPortraitLayer()
    picture(layer, maps[100])
    frame()
    expect(changedCells(picture(layer, maps[190]), picture(new WorldPortraitLayer(), maps[190]))).toBe(0)
  })

  test('the time of a change lies between its bounds', () => {
    expect(WAY_LEAST_S).toBeLessThan(WAY_MOST_S)
    expect(WAY_MOST_S).toBeLessThanOrEqual(1)
  })
})

describe('a town seen from inside', () => {
  const town = (over: Partial<CloserCity>): CloserCity => sampleCity(FAMILY.riverstone, ERA.industrial, PURPOSE.capital, over)
  const settled = (city: CloserCity): Uint8Array => drawCloser(prepareCloser(city), city, 1).slice()

  test('its buildings go up one after another, and it ends as it stands after a reload', () => {
    const small = town({ size: 2, peak: 2 })
    const large = town({ size: 9, peak: 9 })
    const scene = prepareCloser(small)
    const way = new LotWay()
    drawCloser(scene, small, 1, way)
    const from = scene.layers.now
    let last = from
    const heights = new Map<number, number>()
    for (let k = 0; k < WAY_MOST_S * FPS + 2; k++) {
      frame()
      drawCloser(scene, large, 1, way)
      const { layers } = scene
      expect(layers.now).toBeGreaterThanOrEqual(last)
      expect(layers.now - last).toBeLessThanOrEqual(5)
      layers.rise.forEach((rise, lot) => {
        if (rise < 1) {
          expect(rise).toBeGreaterThanOrEqual(heights.get(lot) ?? 0)
          heights.set(lot, rise)
        }
      })
      last = layers.now
    }
    expect(last).toBeGreaterThan(from + 20)
    expect(heights.size).toBeGreaterThan(20)
    expect(changedCells(drawCloser(scene, large, 1, way), settled(large))).toBe(0)
  })

  test('a new age, and a town that dies, end as they stand after a reload, and stand still under pause', () => {
    for (const to of [town({ eraNow: ERA.space, size: 40, peak: 40 }), town({ cause: CAUSE.war })]) {
      const from = town({})
      const scene = prepareCloser(from)
      const way = new LotWay()
      drawCloser(scene, from, 1, way)
      for (let k = 0; k < 12; k++) {
        frame()
        drawCloser(scene, to, 1, way)
      }
      const part = scene.pix.data.slice()
      for (let k = 0; k < 90; k++) {
        frame(1 / FPS, false, false)
        drawCloser(scene, to, 1, way)
      }
      expect(changedCells(scene.pix.data, part)).toBe(0)
      expect(changedCells(part, settled(to))).toBeGreaterThan(100)
      for (let k = 0; k < WAY_MOST_S * FPS; k++) {
        frame()
        drawCloser(scene, to, 1, way)
      }
      expect(changedCells(scene.pix.data, settled(to))).toBe(0)
    }
  })

  test('under reduced motion it shows each state at once', () => {
    const from = town({})
    const to = town({ size: 20, peak: 20 })
    const scene = prepareCloser(from)
    const way = new LotWay()
    drawCloser(scene, from, 1, way)
    frame(1 / FPS, true)
    expect(changedCells(drawCloser(scene, to, 1, way), settled(to))).toBe(0)
  })
})
