import { beforeEach, describe, expect, test } from 'bun:test'
import type { CivInfo } from '../src/app/civBook'
import { CivLayer, type CivSceneInput } from '../src/app/civLayer'
import type { GuardScene } from '../src/app/guardScene'
import type { WorldRow } from '../src/app/worldWatch'
import { ART_SCALE } from '../src/config'
import { Camera, systemViewAlpha } from '../src/render/camera'
import { moonPrep } from '../src/render/closeSceneDraw'
import type { CloseInput } from '../src/render/closeTypes'
import { clearCraftMarks } from '../src/render/craftMarks'
import { Framebuffer } from '../src/render/framebuffer'
import type { GuardShip, GuardSite } from '../src/render/guard/guardRule'
import { miningMarks } from '../src/render/mining/drawMining'
import { scoopSites } from '../src/render/mining/miningRule'
import { depotTurn, heightAt, placeAt } from '../src/render/mining/scoopWay'
import { planetAnchorInto } from '../src/render/planetGeometry'
import { SceneRenderer } from '../src/render/scene'
import type { SystemRoster } from '../src/render/sceneState'
import { collectSystems } from '../src/render/sceneSystems'
import { drawSystemTraffic } from '../src/render/sceneTraffic'
import { clearWorks, forgetWorks, worksDiscs } from '../src/render/sceneWorks'
import type { StationSeat } from '../src/render/stations/stationHomes'
import type { StationLook } from '../src/render/stations/stationRule'
import { STATE } from '../src/render/stations/stations.constants'
import { emptyScene, type CivScene } from '../src/render/territoryScene'
import { Kind } from '../src/sim/bodies'
import { systemOfStar } from '../src/systems'
import { STAGE } from '../src/systems/civ/config'
import type { FrameData } from '../src/worker/protocol'

/* Miners, bases, warships and wrecks (LB-143) from the page's tables to the system view. */

const W = 427
const H = 267
const SEED = 5
const YEAR = 1e10
const look: StationLook = { grown: 4.9, state: STATE.live, ferries: 1 }

function stageOf() {
  for (let id = 7001; ; id++) {
    const spec = systemOfStar(SEED, id)
    const home = spec.planets.find((p) => p.composition === 'rocky' && p.moons.length > 0)
    if (home !== undefined && spec.belts.length > 0 && scoopSites(look, home.index, spec.planets).length > 0) {
      return { id, spec, home, giant: scoopSites(look, home.index, spec.planets)[0].planet }
    }
  }
}

const { id, spec, home, giant } = stageOf()
const { roster } = new SceneRenderer(W, H, SEED) as unknown as { roster: SystemRoster }
const view = { count: 1, kind: new Uint8Array([Kind.Star]), x: new Float64Array([0]), y: new Float64Array([0]), radius: new Float64Array([0.4]), mass: new Float64Array([12]), id: new Float64Array([id]), flags: new Uint8Array([0]), sysId: new Float64Array([id]) }
const seat: StationSeat = { civ: 4, hue: 2, slot: home.index, ring: 1, settled: false, looks: [look] }
const ship = (k: number, foe: boolean): GuardShip => ({ civ: 4, hue: 2, side: foe ? 1 : 0, foe, k, came: -Infinity, left: Infinity })
const war: GuardSite = { slot: home.index, ships: [ship(0, false), ship(1, false), ship(0, true)], wrecks: [{ civ: 4, hue: 2, side: 0, foe: false, most: 4, year: YEAR - 10, came: -Infinity }] }

function draw(put: Partial<CivScene>, zoom: number, slot: number): { fb: Framebuffer; n: number } {
  const camera = new Camera()
  camera.setView(W, H)
  camera.zoom = zoom
  const at = { x: 0, y: 0 }
  planetAnchorInto(at, 0, 0, zoom, spec.planets.find((p) => p.index === slot)!, 3)
  camera.x = at.x / zoom
  camera.y = at.y / zoom
  collectSystems(roster, view, camera, systemViewAlpha(zoom * ART_SCALE), () => spec, SEED, {} as never)
  const fb = new Framebuffer(W, H)
  fb.clear(0)
  const civ = Object.assign(emptyScene(), { craftAlpha: 1, worldYear: YEAR, stationClock: 5 }, put)
  const n = drawSystemTraffic(fb, { epoch: 'cosmos', time: 100, realTime: 3, systemTime: 3, showDarkMatter: false, civ }, { roster, camera, view, seed: SEED, alpha: 1 })
  return { fb, n }
}

beforeEach(() => {
  clearCraftMarks()
  clearWorks()
  forgetWorks()
})

describe('in the system view', () => {
  test('nothing for a system without a people or a war', () => {
    expect(draw({}, 4000, home.index).n).toBe(0)
    expect(worksDiscs()).toHaveLength(0)
  })

  test('a people\'s giant has a scoop, and names keep clear of it', () => {
    const { n } = draw({ stations: new Map([[id, [seat]]]) }, 4000, giant.index)
    expect(n).toBeGreaterThan(0)
    expect(miningMarks().length).toBeGreaterThan(0)
    expect(worksDiscs().some((d) => Math.hypot(d.x - W / 2, d.y - H / 2) < d.r)).toBe(true)
  })

  test('its miners go by their own clock, not by that of the stations', () => {
    const stations = new Map([[id, [seat]]])
    const at = (put: Partial<CivScene>): string => (draw({ stations, ...put }, 4000, giant.index), JSON.stringify(miningMarks()))
    const first = at({ mineClock: 0, stationClock: 5 })
    expect(at({ mineClock: 0, stationClock: 777 })).toBe(first)
    expect(at({ mineClock: 40, stationClock: 5 })).not.toBe(first)
  })

  test('ships and wrecks of a war are drawn with no station there, and names keep clear of them', () => {
    const guards = new Map([[id, [war]]])
    const { n } = draw({ guards }, 9000, home.index)
    expect(n).toBeGreaterThan(0)
    expect(worksDiscs().length).toBeGreaterThan(0)
    const fewer = draw({ guards: new Map([[id, [{ ...war, wrecks: [] }]]]) }, 9000, home.index)
    expect(fewer.n).toBeGreaterThan(0)
    expect(fewer.n).toBeLessThan(n)
    expect(draw({ guards: new Map([[id + 1, [war]]]) }, 9000, home.index).n).toBe(0)
  })

  test('the room of the last draw is let go', () => {
    draw({ guards: new Map([[id, [war]]]) }, 9000, home.index)
    clearWorks()
    expect(worksDiscs()).toHaveLength(0)
  })
})

test('a moon\'s globe is handed the base on it, by its planet\'s own index', () => {
  const base = { grown: 0.2, lit: 1, hue: 2, ruined: false }
  const asked: number[][] = []
  const at = spec.planets.indexOf(home)
  const input = { spec, starSeed: 9, look: undefined, moonBase: (slot: number, moon: number) => (asked.push([slot, moon]), base) } as unknown as CloseInput
  expect(moonPrep(input, at, 0, 250, 'rocky' as never).colony).toBe(base)
  expect(asked).toEqual([[home.index, 0]])
  expect(moonPrep({ ...input, moonBase: undefined }, at, 0, 250, 'rocky' as never).colony).toBeNull()
})

describe('from the tables', () => {
  const person = (p: Partial<CivInfo>): CivInfo => ({ id: 1, parent: -1, stage: STAGE.spacefaring, stageYear: YEAR - 1000, born: YEAR - 1e4, homeHost: 110, slot: 2, seatHost: 110, seatSlot: 2, homeSys: 10, pattern: -1, peak: 1, lights: 1, galaxy: -1, cover: 0.55, P: 0.5, flags: 0, ring: 0, ...p }) as CivInfo
  const row = (wars: number): WorldRow => ({ civ: 1, sysId: 10, slot: 2, stage: STAGE.spacefaring, wars, bits: 0, ended: -1 }) as WorldRow

  function layerOf(): { layer: CivLayer; rows: (next: WorldRow[]) => void; ships: () => number } {
    const layer = new CivLayer()
    let rows: WorldRow[] = [row(0)]
    Object.assign(layer.book, { read: () => false, sysOfHost: (host: number) => host - 100, worldYear: YEAR })
    layer.book.civs.set(1, person({}))
    layer.worldWatch = { get rows() { return rows }, watched: null, detailOf: () => null }
    const { guardScene } = layer as unknown as { guardScene: GuardScene }
    const ships = (): number => (guardScene.sync(layer.book, layer.hues, null, 0, true), guardScene.sites.get(10)?.[0].ships.length ?? 0)
    return { layer, rows: (next) => (rows = next), ships }
  }

  test('a war that starts in the world rows alone brings its ships', () => {
    const { layer, rows, ships } = layerOf()
    layer.observe({} as FrameData, 1)
    expect(ships()).toBe(0)
    rows([row(1)])
    layer.observe({} as FrameData, 2)
    expect(ships()).toBe(4)
  })

  test('with motion reduced, or paused from the start, no tank station stands behind its giant in any year', () => {
    const at = { x: 0, y: 0, z: 0 }
    const view = { count: 0, kind: new Uint8Array(0), x: new Float64Array(0), y: new Float64Array(0), radius: new Float32Array(0), sysId: new Float64Array(0), id: new Float64Array(0) }
    for (let k = 0; k < 200; k++) {
      for (const still of [true, false]) {
        const { layer } = layerOf()
        const year = YEAR + k * 9_770
        Object.assign(layer.book, { worldYear: year })
        layer.fx.clock.note(year, still ? 1000 : 0, 0)
        const input = { view, camera: new Camera(), far: 0, system: 1e9, selected: -1, still } as unknown as CivSceneInput
        layer.scene({ ...input, at: 0 })
        const { mineClock } = layer.scene({ ...input, at: 0.2 })!
        for (let seed = 1; seed <= 5; seed++) {
          placeAt(seed, depotTurn(seed, mineClock), heightAt(0), at)
          expect(at.z).toBeGreaterThanOrEqual(0)
        }
      }
    }
  })

  test('the seat\'s first moon has a base, a world that is no seat none', () => {
    const { layer } = layerOf()
    layer.book.civs.set(1, person({ stage: STAGE.starfaring, stageYear: YEAR - 1e6, ring: 1 }))
    expect(layer.moonBaseAt(10, 2, 0)).toMatchObject({ lit: 1, ruined: false })
    expect(layer.moonBaseAt(10, 3, 0)).toBeNull()
    expect(layer.moonBaseAt(11, 2, 0)).toBeNull()
  })
})
