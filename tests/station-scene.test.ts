import { afterEach, describe, expect, test } from 'bun:test'
import type { CivBook, CivInfo, Epitaph } from '../src/app/civBook'
import { StationScene } from '../src/app/stationScene'
import { STATION_STEP_YEARS } from '../src/app/stationScene.constants'
import { ART_SCALE } from '../src/config'
import { CIV_FLAG } from '../src/features/civs/frame'
import { Camera, SYSTEM_FADE_TO_PX } from '../src/render/camera'
import { CloseRigs } from '../src/render/closeRigs'
import { SceneRenderer } from '../src/render/scene'
import { clearSeats, seatDiscs, type StationSeat } from '../src/render/stations/stationHomes'
import { stationMarks, type StationMark } from '../src/render/stations/drawStations'
import { STATE } from '../src/render/stations/stations.constants'
import type { TagDisc } from '../src/render/systemTag'
import { emptyScene } from '../src/render/territoryScene'
import { Kind } from '../src/sim/bodies'
import { planetSeed, representativeTempK, samplePlanet } from '../src/surface'
import { NEUTRAL_LOOK } from '../src/surface/look'
import { STAGE } from '../src/systems/civ/config'
import { PATTERN } from '../src/systems/civ/patterns'
import { WORLD } from '../src/systems/world/config'

/* Stations (LB-143) from the civ tables to the system view. */

const YEAR = 1e10
const person = (p: Partial<CivInfo>): CivInfo => ({ id: 1, parent: -1, stage: STAGE.starfaring, stageYear: YEAR - 1e6, born: YEAR - 1e6, homeHost: 110, slot: 2, seatHost: 110, seatSlot: 2, homeSys: 10, pattern: -1, peak: 5, cover: 0.55, P: 0.5, flags: 0, ring: 0.5, ...p }) as CivInfo
const epitaph = (p: Partial<Epitaph>): Epitaph => ({ id: 7, homeSys: 10, parent: -1, slot: 2, ice: false, stars: true, peak: 9, ended: YEAR - 5e5, ...p }) as Epitaph

const hues = { hueOf: (civ: number) => civ, changes: 0, size: 1 }
let rev = 0
const bookOf = (civs: CivInfo[], epitaphs: Epitaph[] = [], worldYear = YEAR): CivBook => ({ civs: new Map(civs.map((c) => [c.id, c])), epitaphs: new Map(epitaphs.map((e) => [e.id, e])), rev: ++rev, worldYear, sysOfHost: (host: number) => host - 100 }) as unknown as CivBook

const homesOf = (civs: CivInfo[], epitaphs: Epitaph[] = [], phase = new Map<number, number>()): Map<number, StationSeat[]> => {
  const scene = new StationScene()
  scene.sync(bookOf(civs, epitaphs), hues, phase)
  return scene.homes
}

describe('whose stations stand over which world', () => {
  test('a living people\'s over its seat, joined to the home ring on its birth world alone', () => {
    expect(homesOf([person({})]).get(10)).toMatchObject([{ civ: 1, hue: 1, slot: 2, ring: 0.5, settled: false }])
    const moved = homesOf([person({ seatHost: 111, seatSlot: 3 })])
    expect([...moved.keys()]).toEqual([11])
    expect(moved.get(11)).toMatchObject([{ slot: 3, ring: 0, settled: true }])
    expect(homesOf([person({ seatHost: -1, seatSlot: -1 })]).size).toBe(0)
    expect(homesOf([person({ parent: 4 })]).get(10)).toMatchObject([{ settled: true }])
  })

  test('none under the ice or before the space age; dark in a dark age', () => {
    expect(homesOf([person({ stage: STAGE.spacefaring, flags: CIV_FLAG.ice })]).size).toBe(0)
    expect(homesOf([person({ stage: STAGE.worldwide })]).size).toBe(0)
    expect(homesOf([person({ pattern: PATTERN.darkAge })]).get(10)![0].looks.every((l) => l.state === STATE.dark)).toBe(true)
    expect(homesOf([person({})]).get(10)![0].looks.every((l) => l.state === STATE.live)).toBe(true)
  })

  test('broken ones for as long as ruins show, though nothing in the tables changes', () => {
    const scene = new StationScene()
    const book = bookOf([], [epitaph({ ended: YEAR })])
    scene.sync(book, hues, new Map())
    expect(scene.homes.get(10)![0].looks.every((l) => l.state === STATE.broken)).toBe(true)
    book.worldYear = YEAR + WORLD.ruinFadeYears + STATION_STEP_YEARS
    scene.sync(book, hues, new Map())
    expect(scene.homes.size).toBe(0)
    expect(homesOf([], [epitaph({ stars: false })]).size).toBe(0)
    expect(homesOf([], [epitaph({ slot: -1 })]).size).toBe(0)
  })

  test('a station never shrinks while its people lives: not by plague or war, a swing of wealth or the way out of its shells', () => {
    const grownOf = (p: Partial<CivInfo>, year = YEAR): number => {
      const scene = new StationScene()
      scene.sync(bookOf([person(p)], [], year), hues, new Map())
      return scene.homes.get(10)![0].looks[0].grown
    }
    const space = { stage: STAGE.spacefaring, stageYear: YEAR - 900, born: YEAR - 9000 }
    expect(grownOf({ ...space, cover: 0.3, P: 0.1 })).toBe(grownOf({ ...space, cover: 0.52, P: 0.9 }))
    const away = { parent: 4, born: YEAR - 2e8, ring: 0 }
    expect(grownOf({ ...away, stageYear: YEAR })).toBe(grownOf({ ...away, stage: STAGE.inward, stageYear: YEAR - 2e8 }))
    let was = 0
    for (let years = 0; years < 5e8; years += 1e7) {
      const now = grownOf({ ...away, born: YEAR, stageYear: YEAR + Math.floor(years / 1e8) * 1e8, P: (years / 1e7) % 2 }, YEAR + years)
      expect(now).toBeGreaterThanOrEqual(was)
      was = now
    }
  })

  test('a station of the space age grows in years though nothing in the tables changes', () => {
    const scene = new StationScene()
    const book = bookOf([person({ stage: STAGE.spacefaring, stageYear: YEAR, born: YEAR - 9000 })])
    const grown: number[] = []
    for (const years of [0, 0, 100, 900]) {
      book.worldYear = YEAR + years
      scene.sync(book, hues, new Map())
      grown.push(scene.homes.get(10)![0].looks[0].grown)
    }
    expect(grown[2]).toBeGreaterThan(grown[1])
    expect(grown[3]).toBeGreaterThan(grown[2])
  })

  test('one people a world: the living before the ended, the last to end before the earlier', () => {
    const ends = [epitaph({ id: 7, ended: YEAR - 9e5 }), epitaph({ id: 8, ended: YEAR - 1e5 }), epitaph({ id: 9, ended: YEAR - 5e5, slot: 4 })]
    expect(homesOf([], ends).get(10)!.map((s) => [s.civ, s.slot])).toEqual([[8, 2], [9, 4]])
    expect(homesOf([person({})], ends).get(10)!.map((s) => [s.civ, s.slot])).toEqual([[1, 2], [9, 4]])
  })

  test('its clock starts from the world year of the first look and stands with the game\'s', () => {
    const scene = new StationScene()
    const first = scene.clock(123456, 0)
    expect(scene.clock(999999, 4)).toBe(first + 4)
    expect(new StationScene().clock(123456, 0)).toBe(first)
  })
})

const W = 360
const H = 240
const HOST = 103
const NO_SLOT = 40
const view = { count: 1, kind: new Uint8Array([Kind.Star]), x: new Float64Array([0]), y: new Float64Array([0]), radius: new Float64Array([0.4]), mass: new Float64Array([12]), id: new Float64Array([HOST]), flags: new Uint8Array([0]), sysId: new Float64Array([HOST]) }

interface Drawn { pixels: Uint8Array; marks: StationMark[]; rooms: TagDisc[] }

/* The view on the world in that slot, drawn with its stations and then, from the same place, at no alpha. */
function drawnOver(slot: number): [Drawn, Drawn] {
  const scene = new SceneRenderer(W, H, 5)
  scene.cloudLevel = 'off'
  const camera = new Camera()
  camera.setView(W, H)
  camera.zoom = (SYSTEM_FADE_TO_PX * 40) / ART_SCALE
  const civ = emptyScene()
  civ.stations = new Map([[HOST, homesOf([person({ homeHost: HOST, seatHost: HOST, slot, seatSlot: slot })]).get(HOST - 100)!]])
  const draw = (alpha: number): Drawn => {
    civ.craftAlpha = alpha
    scene.draw(view, camera, { epoch: 'cosmos', time: 100, realTime: 3, systemTime: 3, showDarkMatter: false, civ })
    return { pixels: scene.fb.pixels.slice(), marks: stationMarks().map((m) => ({ ...m })), rooms: [...seatDiscs()] }
  }
  let shown = draw(1)
  const [at] = shown.rooms
  if (at !== undefined) {
    camera.place(camera.screenToWorldX(at.x), camera.screenToWorldY(at.y))
  }
  for (let k = 0; k < 8; k++) {
    shown = draw(1)
  }
  return [shown, draw(0)]
}

describe('the system view', () => {
  afterEach(clearSeats)

  test('draws them where no craft fly, with room kept clear for a name over or under them, and none at zero alpha', () => {
    const [shown, none] = drawnOver(0)
    expect([none.marks.length, none.rooms.length]).toEqual([0, 0])
    expect(shown.marks.length).toBe(2)
    expect(shown.pixels).not.toEqual(none.pixels)
    const [room] = shown.rooms
    expect(room.side).toBeGreaterThan(room.r)
    for (const m of shown.marks) {
      expect(Math.abs(m.x - room.x)).toBeLessThan(room.side!)
      expect(Math.abs(m.y - room.y)).toBeLessThan(room.r)
    }
  })

  test('none over a slot that has no planet', () => {
    expect(drawnOver(NO_SLOT)[0].marks.length).toBe(0)
  })
})

describe('a look at a world\'s globe', () => {
  test('gives it once it is made and asks for no work', () => {
    const rigs = new CloseRigs()
    rigs.beginFrame()
    expect(rigs.peek('a')).toBeNull()
    const prep = { planet: samplePlanet('barren', planetSeed(5, 3)), cls: 'barren' as const, starSeed: 5, seedIndex: 3, tempK: representativeTempK('barren'), look: { ...NEUTRAL_LOOK } }
    const rig = rigs.acquire('a', true, () => prep, { x: 1, y: 0 }, 0)
    expect(rig?.ready).toBe(true)
    expect(rigs.peek('a')).toBe(rig)
    expect(rigs.peek('b')).toBeNull()
  })
})
