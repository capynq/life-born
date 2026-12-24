import { beforeEach, describe, expect, test } from 'bun:test'
import type { Flight } from '../src/app/civFlight'
import { CraftScene } from '../src/app/craftScene'
import { moonBaseWord, worksHoverAt, type WorksWorld, type WorkHover } from '../src/app/worksHover'
import { ART_SCALE } from '../src/config'
import { civWord } from '../src/names/civNames'
import { Camera, systemViewAlpha } from '../src/render/camera'
import { coverAt, addDisc, clearDiscs, passOver, type Cover } from '../src/render/craftDiscs'
import { clearCraftMarks, legMarks } from '../src/render/craftMarks'
import { Framebuffer } from '../src/render/framebuffer'
import { guardMarks } from '../src/render/guard/drawGuard'
import type { GuardShip, GuardSite } from '../src/render/guard/guardRule'
import { miningMarks } from '../src/render/mining/drawMining'
import { scoopSites } from '../src/render/mining/miningRule'
import { planetAnchorInto } from '../src/render/planetGeometry'
import { SceneRenderer } from '../src/render/scene'
import type { SystemRoster } from '../src/render/sceneState'
import { collectSystems } from '../src/render/sceneSystems'
import { drawSystemTraffic } from '../src/render/sceneTraffic'
import { TRIP_HOLD_S } from '../src/render/sceneTraffic.constants'
import { clearWorks, forgetWorks } from '../src/render/sceneWorks'
import { sightMarks } from '../src/render/sights/drawSight'
import { SIGHT } from '../src/render/sights/sights.constants'
import { stationMarks, type StationMark } from '../src/render/stations/drawStations'
import type { StationSeat } from '../src/render/stations/stationHomes'
import type { StationLook } from '../src/render/stations/stationRule'
import { STATE } from '../src/render/stations/stations.constants'
import { emptyScene, type CivScene } from '../src/render/territoryScene'
import type { CraftLeg } from '../src/render/trafficTypes'
import { yardMarks } from '../src/render/yards/drawYard'
import { Kind } from '../src/sim/bodies'
import { systemOfStar } from '../src/systems'

/* The hover of what a people built or flies round its worlds (LB-143): drawn by the real painters, asked at the places they drew. */

const W = 427
const H = 267
const SEED = 5
const YEAR = 1e10
const FAR = 99
const HERE = { came: -Infinity, left: Infinity }
const people = (civ: number): string => civWord(SEED, civ)
const lookOf = (state: StationLook['state']): StationLook => ({ grown: 4.9, state, ferries: 1 })

function stageOf() {
  for (let id = 7001; ; id++) {
    const spec = systemOfStar(SEED, id)
    const home = spec.planets.find((p) => p.composition === 'rocky')
    const [site] = home === undefined ? [] : scoopSites(lookOf(STATE.live), home.index, spec.planets)
    if (home !== undefined && site !== undefined) {
      return { id, spec, home, giant: site.planet }
    }
  }
}

const { id, spec, home, giant } = stageOf()
const { roster } = new SceneRenderer(W, H, SEED) as unknown as { roster: SystemRoster }
const view = { count: 1, kind: new Uint8Array([Kind.Star]), x: new Float64Array([0]), y: new Float64Array([0]), radius: new Float64Array([0.4]), mass: new Float64Array([12]), id: new Float64Array([id]), flags: new Uint8Array([0]), sysId: new Float64Array([id]) }
const seatOf = (state: StationLook['state']): StationSeat => ({ civ: 4, hue: 2, slot: home.index, ring: 1, settled: false, looks: [lookOf(state)] })
const ship = (k: number, foe: boolean): GuardShip => ({ civ: 4, hue: 2, side: foe ? 1 : 0, foe, k, ...HERE })
const war: GuardSite = { slot: home.index, ships: [ship(0, false), ship(0, true)], wrecks: [{ civ: 4, hue: 2, side: 0, foe: false, most: 3, year: YEAR - 10, came: -Infinity }] }

let clock = 0

function draw(put: Partial<CivScene>, zoom: number, slot = home.index, now = 3): void {
  const camera = new Camera()
  camera.setView(W, H)
  camera.zoom = zoom
  const at = { x: 0, y: 0 }
  planetAnchorInto(at, 0, 0, zoom, spec.planets.find((p) => p.index === slot)!, 3)
  camera.x = at.x / zoom
  camera.y = at.y / zoom
  collectSystems(roster, view, camera, systemViewAlpha(zoom * ART_SCALE), () => spec, SEED, {} as never)
  const scene = Object.assign(emptyScene(), { craftAlpha: 1, worldYear: YEAR, stationClock: 5 }, put)
  drawSystemTraffic(new Framebuffer(W, H), { epoch: 'cosmos', time: 100, realTime: now, systemTime: now, showDarkMatter: false, civ: scene }, { roster, camera, view, seed: SEED, alpha: 1 })
}

/* A station is cut in one draw and shown from the next. */
function drawStation(state: StationLook['state'], now = 3): StationMark {
  const put = { stations: new Map([[id, [seatOf(state)]]]) }
  draw(put, 27000, home.index, now)
  draw(put, 27000, home.index, now)
  return stationMarks()[0]
}

const world: WorksWorld = { seed: SEED, nameOf: (sysId) => (sysId >= FAR ? `Veru ${sysId}` : '') }
const hover = (x: number, y: number, at = (clock += 100)): WorkHover | null => worksHoverAt(x, y, at, world)
const over = (m: { x: number; y: number }): string => hover(m.x, m.y)?.text ?? ''

beforeEach(() => {
  clearCraftMarks()
  clearWorks()
  forgetWorks()
  hover(-1e4, -1e4)
})

describe('the hover names', () => {
  test('a station, by its age and state, and nothing away from it', () => {
    const m = drawStation(STATE.live)
    expect(over(m)).toBe(`Station city of ${people(4)}`)
    expect(hover(m.x + m.w, m.y + m.w)).toBeNull()
    expect(over(drawStation(STATE.dark))).toEndWith('· dark')
    expect(over(drawStation(STATE.broken))).toBe(`Broken station · ${people(4)} are gone`)
  })

  test('warships of both sides and the wrecks', () => {
    draw({ guards: new Map([[id, [war]]]) }, 27000)
    const said = new Set(guardMarks().map(over))
    expect(said).toContain(`Warship of ${people(4)} · guards this world`)
    expect(said).toContain(`Warship of ${people(4)} · the other side of their war`)
    expect(said).toContain(`Wreck of a warship of ${people(4)}`)
  })

  test('a fuel depot, and no scoop ship', () => {
    draw({ stations: new Map([[id, [seatOf(STATE.live)]]]) }, 9000, giant.index)
    const depots = miningMarks().filter((m) => m.kind === 'depot')
    expect(over(depots[0])).toBe(`Fuel depot of ${people(4)}`)
    const away = miningMarks().filter((m) => m.kind !== 'depot' && depots.every((d) => Math.hypot(m.x - d.x, m.y - d.y) > d.len + 4))
    expect(away.map(over).filter((text) => text !== '')).toEqual([])
  })

  test('a yard and what it is for', () => {
    const yard = { slot: home.index, civ: 4, hue: 2, swarm: null, big: null }
    draw({ yards: new Map([[id, [{ ...yard, big: HERE }]]]) }, 27000)
    expect(over(yardMarks().find((m) => m.kind === 'yard')!)).toBe(`Shipyard of ${people(4)} · a colony ship left from here`)
  })

  test('a fleet, a flagship and a cold ship', () => {
    const sight = { slot: home.index, civ: 4, hue: 2, odd: null, ships: 3, ...HERE }
    for (const [kind, words] of [[SIGHT.fleet, `Fleet of ${people(4)} · a golden age`], [SIGHT.derelict, `Cold ship · ${people(4)} are long gone`]] as const) {
      draw({ sights: new Map([[id, { ...sight, kind }]]) }, 9000)
      expect(over(sightMarks()[0])).toBe(words)
    }
  })

  test('the yard that is drawn, where two peoples share its world', () => {
    const at = { slot: home.index, hue: 2, swarm: null, big: null }
    draw({ yards: new Map([[id, [{ ...at, civ: 6, big: HERE }, { ...at, civ: 4, swarm: HERE }]]]) }, 27000)
    expect(new Set(yardMarks().map(over))).toEqual(new Set([`Shipyard of ${people(4)} · builds craft for their swarm`]))
  })

  test('no trade for a yard that gives way to another people over its world, though it is still listed as working', () => {
    const at = { slot: home.index, hue: 2, swarm: null, big: null }
    const works = { ...at, civ: 6, big: HERE }
    draw({ yards: new Map([[id, [works]]]) }, 27000)
    expect(over(yardMarks()[0])).toBe(`Shipyard of ${people(6)} · a colony ship left from here`)
    draw({ stationClock: 5.4, yards: new Map([[id, [works, { ...at, civ: 4, swarm: { came: 5, left: Infinity } }]]]) }, 27000)
    const theirs = yardMarks().filter((m) => m.of.civ === 6)
    expect(theirs.length).toBeGreaterThan(0)
    expect(theirs.map((m) => [m.of.swarm, m.of.big])).toEqual(theirs.map(() => [false, false]))
    expect(yardMarks().filter((m) => m.of.civ === 4).every((m) => m.of.swarm)).toBe(true)
  })

  test('a yard that goes by its own people, not by the ones that stay', () => {
    const at = { slot: home.index, hue: 2, swarm: null, big: null }
    const theirs = { ...at, slot: giant.index, civ: 6, big: HERE }
    draw({ yards: new Map([[id, [{ ...at, civ: 4, swarm: HERE }, theirs]]]) }, 27000)
    draw({ stationClock: 5.4, yards: new Map([[id, [theirs]]]) }, 27000)
    const mine = yardMarks().find((m) => m.of.civ === 4)!
    expect(over(mine)).toBe(`Shipyard of ${people(4)}`)
    draw({ stationClock: 5.4, yards: new Map([[id, [{ ...at, civ: 4, swarm: { came: -Infinity, left: 5.4 } }]]]) }, 27000)
    expect(over(yardMarks()[0])).toBe(`Shipyard of ${people(4)}`)
  })

  const flight = (more: Partial<Flight>): Flight => ({ civ: 4, from: id, to: FAR, launch: YEAR - 5, arrive: YEAR + 1000, probe: false, born: 0, streak: false, ...more })
  const legsOf = (flights: Flight[]): CraftLeg[] => {
    const craft = new CraftScene()
    const systems = [id, FAR, FAR + 1, FAR + 2]
    const book = { civs: new Map(), indexOfSys: new Map(systems.map((sys, k) => [sys, k])) }
    const spots = { x: Float64Array.of(0, 900, -700, 100), y: Float64Array.of(0, 100, 500, -800), id: Float64Array.of(id, 1, 2, 3), count: 4 }
    craft.placeLegs(book as never, { flights: new Map(flights.map((f, k) => [k, f])), clock: { run: 0.5, year: YEAR, pace: 10 } } as never, spots as never, () => 2)
    return craft.legs
  }

  test('a colony ship by where it is bound, a probe by where it comes from', () => {
    draw({ craftLegs: legsOf([flight({})]) }, 4000)
    expect(over(legMarks()[0])).toBe(`Colony ship of ${people(4)} · to Veru ${FAR}`)
    draw({ craftLegs: legsOf([flight({ from: FAR, to: id, probe: true, launch: YEAR - 1000, arrive: YEAR + 5 })]) }, 4000)
    expect(over(legMarks()[0])).toBe(`Probe of ${people(4)} · from Veru ${FAR}`)
    Object.assign(legMarks()[0].leg, { far: 1 })
    expect(over(legMarks()[0])).toBe(`Probe of ${people(4)}`)
  })

  test('each of three probes sent in one year by its own star', () => {
    draw({ craftLegs: legsOf([0, 1, 2].map((k) => flight({ to: FAR + k, probe: true }))) }, 4000)
    expect(legMarks().map(over)).toEqual([0, 1, 2].map((k) => `Probe of ${people(4)} · to Veru ${FAR + k}`))
  })

  test('a base on a moon, as it stands', () => {
    expect(moonBaseWord(null)).toBe('')
    const words = [{ ruined: false, lit: 1 }, { ruined: false, lit: 0 }, { ruined: true, lit: 0 }].map(moonBaseWord)
    expect(new Set(words).size).toBe(3)
    expect(words[0]).toBe('a moon base')
  })
})

/* The first disc is the one it passes before, or behind. */
const under = (m: { x: number; y: number; cover: Cover }, len: number, before: boolean, ...discs: [number, number, number][]): void => {
  const { x, y } = m
  clearDiscs()
  discs.forEach(([dx, dy, r]) => addDisc(x + dx, y + dy, r))
  passOver(before ? 0 : -1)
  Object.assign(m, { cover: coverAt(x, y, len) })
}

describe('against the worlds round it', () => {
  test('its hull wins in front of a world much larger, never over a small one or from behind', () => {
    const m = drawStation(STATE.live)
    under(m, m.w, true, [0, 0, m.w * 4])
    expect(hover(m.x, m.y)).not.toBeNull()
    expect(hover(m.x + m.w / 2 + 1, m.y)).toBeNull()
    under(m, m.w, true, [0, 0, m.w / 2])
    expect(hover(m.x, m.y)).toBeNull()
    under(m, m.w, false, [0, 0, m.w * 4])
    expect(hover(m.x, m.y)).toBeNull()
  })

  test('any other disc over it hides it too, where it lies', () => {
    const m = drawStation(STATE.live)
    under(m, m.w, true, [0, 0, m.w * 4], [m.w / 2, 0, m.w / 3])
    expect(hover(m.x + m.w / 3, m.y)).toBeNull()
    expect(hover(m.x - m.w / 4, m.y)).not.toBeNull()
  })

  test('one wholly behind a disc is not named beside its edge', () => {
    const m = drawStation(STATE.live)
    Object.assign(m, { w: 2 })
    under(m, m.w, false, [-30, 0, 31.5])
    expect(hover(m.x + 2, m.y)).toBeNull()
    under(m, m.w, false, [-30, 0, 20])
    expect(hover(m.x + 2, m.y)).not.toBeNull()
  })

  test('a warship behind its world is not named, one beside it is', () => {
    const seen = { hidden: 0, clear: 0 }
    for (let at = 3; at < 200; at += 5) {
      draw({ stationClock: at, guards: new Map([[id, [war]]]) }, 27000, home.index, at)
      for (const m of guardMarks().filter((q) => !q.wreck)) {
        if (m.cover.hide.some((d) => Math.hypot(d.x - m.x, d.y - m.y) < d.r)) {
          seen.hidden++
          expect(over(m)).toBe('')
        } else if (m.cover.before === null && m.cover.hide.every((d) => Math.hypot(d.x - m.x, d.y - m.y) > d.r + m.len)) {
          seen.clear++
          expect(over(m)).not.toBe('')
        }
      }
    }
    expect(seen.hidden).toBeGreaterThan(0)
    expect(seen.clear).toBeGreaterThan(0)
  })

  test('as drawn, its own world hides it only on the far side', () => {
    const seen = { near: 0, far: 0 }
    for (let at = 3; at < 200; at += 5) {
      const m = drawStation(STATE.live, at)
      const onWorld = [...m.cover.hide, m.cover.before].some((d) => d !== null && d.r > m.w && Math.hypot(d.x - m.x, d.y - m.y) < d.r)
      if (onWorld) {
        seen[m.z > 0 ? 'near' : 'far']++
        expect(over(m) !== '').toBe(m.z > 0)
      }
    }
    expect(seen.near).toBeGreaterThan(0)
    expect(seen.far).toBeGreaterThan(0)
  })
})

describe('under a still pointer', () => {
  test('a mark that flies on keeps its words a moment, and lets go when the pointer moves', () => {
    const m = drawStation(STATE.live)
    const { x, y } = m
    const text = hover(x, y, clock)!.text
    Object.assign(m, { x: x + 60 })
    expect(hover(x, y, clock + TRIP_HOLD_S / 2)).toMatchObject({ text, x: x + 60 })
    expect(hover(x, y, clock + TRIP_HOLD_S + 0.1)).toBeNull()
    expect(hover(x + 60, y, clock)).not.toBeNull()
    expect(hover(x + 20, y, clock + 0.1)).toBeNull()
  })

  test('a held mark goes silent when it slips behind its world', () => {
    const m = drawStation(STATE.live)
    const { x, y } = m
    expect(hover(x, y, clock)).not.toBeNull()
    Object.assign(m, { x: x + 60 })
    under(m, m.w, false, [m.w * 4, 0, m.w * 3])
    expect(hover(x, y, clock + 0.1)).not.toBeNull()
    under(m, m.w, false, [m.w, 0, m.w * 3])
    expect(hover(x, y, clock + 0.1)).toBeNull()
  })

  test('the words stay with their own thing when the marks come in another order', () => {
    const yard = { hue: 2, swarm: null, big: HERE }
    const pair = [{ ...yard, slot: home.index, civ: 4 }, { ...yard, slot: giant.index, civ: 6 }]
    draw({ yards: new Map([[id, pair]]) }, 27000)
    const m = yardMarks().find((q) => q.of.civ === 4 && q.kind === 'yard')!
    const spot = { x: m.x, y: m.y }
    const text = hover(spot.x, spot.y, clock)!.text
    clearWorks()
    forgetWorks()
    draw({ yards: new Map([[id, [...pair].reverse()]]) }, 27000)
    for (const q of yardMarks()) {
      Object.assign(q, { x: q.x + 90 })
    }
    expect(hover(spot.x, spot.y, clock + 0.1)?.text).toBe(text)
  })
})
