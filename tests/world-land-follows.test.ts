import { describe, expect, test } from 'bun:test'
import { handPreview } from '../src/features/hand'
import { civStateOf } from '../src/features/civs/state'
import { catchUpWorlds, setWorldsBudget, setWorldsForced, setWorldWatch, worldsStateOf, type WorldRecord } from '../src/features/worlds'
import { isLandRow, keyOfRow, landRowOf } from '../src/features/worlds/landRow'
import { buildOf, landKeyText, landOf as landOfRecord } from '../src/features/worlds/state'
import { advance } from '../src/systems/civ/loop'
import { numbersDigest } from '../src/systems/civ/digest'
import { buildLand } from '../src/systems/world/land'
import { LOG, NO_CITY, NONE, RUIN, SNAP } from '../src/systems/world/config'
import { remapLand } from '../src/systems/world/remap'
import { runTo } from '../src/systems/world/run'
import { exportWorld, worldDigest } from '../src/systems/world/state'
import { advanceWorld, type LandSource } from '../src/systems/world/tick'
import type { City } from '../src/systems/world/types'
import { SimHost } from '../src/worker/simHost'
import { FIXTURE_600, openSave, worldOf } from './helpers/civSim'
import { sendPower, type PowerTarget } from './helpers/handPowers'
import { foundHomeCivs, HOMES, homeSetUp, pinsOf, plainTo, recordsOf } from './helpers/worldSim'
import { landOf, leapYear, newRun } from './helpers/worldRun'

const TIMEOUT = 300_000
const SETUP = 60
const AFTER = 400
/* A founding stride with a home world that a climate step moves to another class, which not every stride has; a step into lava does not settle (its temperature is read anew). */
const EVERY = 5

function resumed(host: SimHost): SimHost {
  const save = host.takeSave(0)
  return new SimHost({ seed: host.region.seed, threads: 0, resume: { snapshot: save.snapshot, host: save.host } })
}

/* A climate step on a home world that changes its class: the first record whose preview does, with the command the page would send. */
function stepOnHome(host: SimHost): { record: WorldRecord; found: PowerTarget } {
  const w = worldOf(host)
  for (const record of recordsOf(host)) {
    const hostId = civStateOf(host.region).host[w.civs[record.civ].home]
    const target = { hostId, sysId: record.key.sysId, slot: record.key.slot, moon: -1 }
    for (const arg of [-1, 1]) {
      const preview = handPreview(host.region, 1, 'climate', target, arg, 2)
      if (preview.refusal === 0 && preview.before.cls !== preview.after.cls) {
        return { record, found: { target, arg, preview } }
      }
    }
  }
  throw new Error('no home world whose climate step changes its class')
}

function setUp(): { host: SimHost; civ: number; before: string; after: string } {
  const host = openSave(FIXTURE_600)
  foundHomeCivs(host, HOMES, EVERY)
  plainTo(host, host.region.steps + SETUP)
  const { record, found } = stepOnHome(host)
  const before = landKeyText(record.key)
  sendPower(host, 1, 'climate', found)
  return { host, civ: record.civ, before, after: found.preview.after.cls as string }
}

function recordOf(host: SimHost, civ: number): WorldRecord {
  return recordsOf(host).find((r) => r.civ === civ) as WorldRecord
}

function landRowsOf(record: WorldRecord): number[][] {
  return record.world.queue.filter(isLandRow)
}

const arms = new Map<string, { digest: string; pins: ReturnType<typeof pinsOf> }>()

function armOf(name: string, set: (host: SimHost, civ: number) => void): { digest: string; pins: ReturnType<typeof pinsOf> } {
  let arm = arms.get(name)
  if (arm === undefined) {
    const { host, civ } = setUp()
    const record = recordOf(host, civ)
    set(host, civ)
    setWorldWatch(host.region, name === 'watched' ? { sysId: record.key.sysId, slot: record.key.slot } : null)
    plainTo(host, host.region.steps + AFTER)
    const pins = pinsOf(host)
    arm = { digest: pins.worlds, pins }
    arms.set(name, arm)
  }
  return arm
}

describe('a hand climate step on a home world', () => {
  test('queues a year-stamped land row at once, and the world swaps to the new land and rebuilds it', () => {
    const { host, civ, before } = setUp()
    const record = recordOf(host, civ)
    expect(landRowsOf(record).length).toBe(1)
    const row = landRowsOf(record)[0]
    const next = keyOfRow(record.key, row)
    expect(landKeyText(next)).not.toBe(before)
    expect(row[0]).toBe(worldOf(host).civYear)
    expect(landKeyText(record.key)).toBe(before)
    /* A busy world's log holds its latest rows only, so it is read as soon as the row is taken. */
    for (let k = 0; k < AFTER && landRowsOf(record).length > 0; k++) {
      host.region.step()
      catchUpWorlds(host.region)
    }
    expect(landRowsOf(record).length).toBe(0)
    expect(landKeyText(record.key)).toBe(landKeyText(next))
    expect(record.world.landKey).toBe(landKeyText(next))
    expect(record.key.cls).not.toBe(before.split(':')[2])
    const state = worldsStateOf(host.region)
    const land = landOfRecord(state, record)
    expect(land).not.toBeNull()
    expect(buildOf(state, record.key)?.land).toBe(land)
    const log = record.world.log.find((entry) => entry[1] === LOG.landChanged)
    expect(log).toBeDefined()
    const snap = record.world.snaps.era.find((s) => s.kind === SNAP.land)
    expect(snap?.land).toBe(landKeyText(next))
    const earlier = [...record.world.snaps.era, ...record.world.snaps.keys].filter((s) => s.year < (snap?.year ?? 0))
    for (const s of earlier) {
      expect(s.land).toBe(before)
    }
  }, TIMEOUT)

  test('the worlds digest is the same with and without a watched world, at every budget and forced, across the change', () => {
    const plain = armOf('plain', () => {})
    for (const [name, set] of [
      ['watched', () => {}],
      ['one', (host: SimHost) => setWorldsBudget(host.region, 1)],
      ['unlimited', (host: SimHost) => setWorldsBudget(host.region, Infinity)],
      ['forced', (host: SimHost) => setWorldsForced(host.region, true)],
    ] as [string, (host: SimHost, civ: number) => void][]) {
      expect({ name, ...armOf(name, set).pins }).toEqual({ name, ...plain.pins })
    }
  }, 4 * TIMEOUT)

  test('a save in the middle of the sliced rebuild resumes to the uninterrupted digest', () => {
    const plain = armOf('plain', () => {})
    const { host, civ } = setUp()
    setWorldsBudget(host.region, 1)
    let mid: SimHost | null = null
    for (let k = 0; k < 400 && mid === null; k++) {
      host.region.step()
      const record = recordOf(host, civ)
      const head = record.world.queue[0]
      const build = head !== undefined && isLandRow(head) ? buildOf(worldsStateOf(host.region), keyOfRow(record.key, head)) : undefined
      if (build !== undefined && build.land === null && build.done > 0) {
        mid = resumed(host)
      }
    }
    expect(mid).not.toBeNull()
    const back = mid as SimHost
    const goal = plain.pins.steps
    plainTo(back, goal)
    plainTo(host, goal)
    expect(pinsOf(back)).toEqual(pinsOf(host))
    expect(pinsOf(host).worlds).toBe(plain.digest)
  }, TIMEOUT)
})

describe('a world whose land never changes', () => {
  test('carries no land row, stores its own land key, and the rest of its world keeps its pin', () => {
    const { host } = homeSetUp()
    plainTo(host, host.region.steps + 600)
    catchUpWorlds(host.region)
    const out: number[] = []
    for (const r of recordsOf(host)) {
      expect(landRowsOf(r)).toEqual([])
      expect(r.world.landKey).toBe(landKeyText(r.key))
      const w = exportWorld(r.world) as Record<string, unknown> & { snaps: { era: { land?: string }[]; keys: { land?: string }[] } }
      delete w.landKey
      for (const s of [...w.snaps.era, ...w.snaps.keys]) {
        delete s.land
      }
      const text = JSON.stringify(w)
      const k = r.key
      const codes = [r.civ, k.sysId, k.slot, k.seed, k.wet, k.bare, k.tempK, k.under, r.decided, r.ended]
      for (let i = 0; i < text.length; i += 4) {
        codes.push(text.charCodeAt(i) + 256 * (text.charCodeAt(i + 1) || 0) + 65536 * (text.charCodeAt(i + 2) || 0) + 16777216 * (text.charCodeAt(i + 3) || 0))
      }
      out.push(parseInt(numbersDigest(codes).slice(0, 8), 16))
    }
    expect(numbersDigest(out)).toBe('5bc1ae54903d5dc0')
  }, TIMEOUT)
})

function cellsOfRegion(land: ReturnType<typeof landOf>['land'], region: number): number[] {
  const out: number[] = []
  for (let cell = 0; cell < land.cellRegion.length; cell++) {
    if (land.cellRegion[cell] === region && land.hab[cell] === 1) {
      out.push(cell)
    }
  }
  return out
}

describe('the remap on a changed land', () => {
  const built = landOf('temperate', 1002)
  const run = newRun('temperate', 2)
  runTo(run, leapYear('temperate', 2))
  const world = run.world
  const year = world.year
  const from = built.land
  const live = world.cities.filter((c) => c.diedAt < 0)

  function pick(skip: Set<number>, test: (city: City) => boolean): City {
    const city = live.find((c) => !skip.has(c.region) && from.site[c.region] >= 0 && test(c))
    if (city === undefined) {
      throw new Error('no such live town')
    }
    skip.add(city.region)
    return city
  }

  test('a town on a lost site becomes a ruin of the cause the site shows, people scale by area, an emptied region is given up', () => {
    const taken = new Set<number>()
    const drowned = pick(taken, () => true)
    const iced = pick(taken, () => true)
    const dried = pick(taken, () => true)
    const gone = pick(taken, (c) => world.owner[c.region] !== NONE)
    const shrunk = pick(taken, (c) => cellsOfRegion(from, c.region).length >= 8 && world.pop[c.region] > 0)
    const input = { ...built.input, hab: Uint8Array.from(built.input.hab), water: Uint8Array.from(built.input.water), frozen: Uint8Array.from(built.input.frozen as Uint8Array) }
    const lose = (cell: number, water: number, frozen: number): void => {
      input.hab[cell] = 0
      input.water[cell] = water
      input.frozen[cell] = frozen
    }
    lose(from.site[drowned.region], 1, 0)
    lose(from.site[iced.region], 0, 1)
    lose(from.site[dried.region], 0, 0)
    for (const cell of cellsOfRegion(from, gone.region)) {
      lose(cell, 1, 0)
    }
    const spare = cellsOfRegion(from, shrunk.region).find((cell) => cell !== from.site[shrunk.region]) as number
    lose(spare, 1, 0)
    const to = buildLand(input, from.partition)
    const popBefore = Float64Array.from(world.pop)
    const countryBefore = world.owner[gone.region]
    const cache = world.cache
    remapLand(world, from, to, year)
    expect(world.cities.find((c) => c.id === drowned.id)).toMatchObject({ diedAt: year, cause: RUIN.drowned })
    expect(world.cities.find((c) => c.id === iced.id)).toMatchObject({ diedAt: year, cause: RUIN.iced })
    expect(world.cities.find((c) => c.id === dried.id)).toMatchObject({ diedAt: year, cause: RUIN.dried })
    expect(world.cities.find((c) => c.id === gone.id)).toMatchObject({ diedAt: year, cause: RUIN.drowned })
    expect(world.city[drowned.region]).toBe(NO_CITY)
    expect(world.owner[gone.region]).toBe(NONE)
    expect(world.pop[gone.region]).toBe(0)
    expect(world.settled[gone.region]).toBe(0)
    expect(countryBefore).not.toBe(NONE)
    const after = to.habitable[shrunk.region] === 1 ? to.area[shrunk.region] : 0
    expect(after).toBeLessThan(from.area[shrunk.region])
    expect(world.pop[shrunk.region]).toBeCloseTo((popBefore[shrunk.region] * after) / from.area[shrunk.region], 9)
    expect(world.cities.find((c) => c.id === shrunk.id)?.diedAt).toBe(-1)
    for (const c of world.countries) {
      expect(c.regions).toBe(Array.from(world.owner).filter((o) => o === c.id).length)
    }
    const last = world.log.filter((row) => row[1] === LOG.landChanged).at(-1)
    expect(last?.[0]).toBe(year)
    expect(last?.[2]).toBeGreaterThanOrEqual(4)
    expect(last?.[3]).toBeGreaterThanOrEqual(1)
    expect(world.snaps.era.at(-1)).toMatchObject({ kind: SNAP.land, year })
    expect(world.snaps.era.at(-1)?.land).toBeUndefined()
    expect(world.cache).toBe(cache)
    advanceWorld(world, to, year + 5000, 3)
    for (const c of world.countries) {
      expect(c.ended >= 0 || c.regions > 0).toBe(true)
    }
  }, TIMEOUT)
})

describe('a silent flip and a loud one', () => {
  const built = landOf('temperate', 1002)
  const from = built.land

  function fresh(): { world: ReturnType<typeof newRun>['world']; year: number } {
    const run = newRun('temperate', 2)
    runTo(run, leapYear('temperate', 2))
    return { world: run.world, year: run.world.year }
  }

  test('a new land with no effect on towns or regions leaves no log row and no picture, unless the class, wet or bare changed', () => {
    const quiet = fresh()
    const logs = quiet.world.log.length
    const pictures = quiet.world.snaps.era.length
    const same = buildLand({ ...built.input, hab: Uint8Array.from(built.input.hab) }, from.partition)
    remapLand(quiet.world, from, same, quiet.year)
    expect(quiet.world.log.length).toBe(logs)
    expect(quiet.world.snaps.era.length).toBe(pictures)
    expect(quiet.world.cities.every((c) => c.diedAt < 0 || c.cause !== RUIN.drowned)).toBe(true)
    const loud = fresh()
    remapLand(loud.world, from, same, loud.year, true)
    expect(loud.world.log.at(-1)).toEqual([loud.year, LOG.landChanged, 0, 0, -1])
    expect(loud.world.snaps.era.at(-1)).toMatchObject({ kind: SNAP.land, year: loud.year })
  }, TIMEOUT)

  test('a town lost or a region emptied is written even when the class did not change', () => {
    const { world, year } = fresh()
    const town = world.cities.find((c) => c.diedAt < 0 && from.site[c.region] >= 0) as City
    const input = { ...built.input, hab: Uint8Array.from(built.input.hab), water: Uint8Array.from(built.input.water) }
    input.hab[from.site[town.region]] = 0
    input.water[from.site[town.region]] = 1
    remapLand(world, from, buildLand(input, from.partition), year)
    expect(world.log.at(-1)?.[1]).toBe(LOG.landChanged)
    expect(world.log.at(-1)?.[2]).toBeGreaterThanOrEqual(1)
    expect(world.snaps.era.at(-1)).toMatchObject({ kind: SNAP.land, year })
  }, TIMEOUT)
})

describe('a country whose every region is lost', () => {
  test('is left with no region and ends at once with cause countryFell, not conquest', () => {
    const built = landOf('temperate', 1002)
    const run = newRun('temperate', 2)
    runTo(run, leapYear('temperate', 2))
    const world = run.world
    const from = built.land
    const alive = world.countries.filter((c) => c.ended < 0 && c.regions > 0).sort((a, b) => a.regions - b.regions || a.id - b.id)
    const doomed = alive[0]
    expect(alive.length).toBeGreaterThan(1)
    const input = { ...built.input, hab: Uint8Array.from(built.input.hab), water: Uint8Array.from(built.input.water) }
    for (let cell = 0; cell < from.cellRegion.length; cell++) {
      if (world.owner[from.cellRegion[cell]] === doomed.id) {
        input.hab[cell] = 0
        input.water[cell] = 1
      }
    }
    const to = buildLand(input, from.partition)
    remapLand(world, from, to, world.year)
    expect(doomed.regions).toBe(0)
    expect(doomed.ended).toBe(world.year)
    expect(doomed.cause).toBe(LOG.countryFell)
    advanceWorld(world, to, world.year + 20000, 2)
    expect(doomed.cause).toBe(LOG.countryFell)
  }, TIMEOUT)
})

describe('a land row in the pure tick loop', () => {
  const built = landOf('temperate', 1002)
  const other = landOf('frozen', 1002)
  const row = (year: number): number[] => landRowOf(year, { sysId: 0, slot: 0, seed: 0, cls: 'frozen', wet: 0, bare: 0, tempK: 255, under: 0 })

  function arc(chunk: number, lag: number): string {
    const run = newRun('temperate', 2)
    runTo(run, leapYear('temperate', 2) - 2000)
    const at = run.civ.civYear
    run.world.queue.push(row(at))
    advance(run.civ, at + 2e6)
    let calls = 0
    let land = built.land
    const source: LandSource = {
      landFor: () => (calls++ < lag ? null : { land: other.land, key: 'frozen', loud: true }),
      applied: () => {
        land = other.land
      },
    }
    for (let guard = 0; guard < 1_000_000; guard++) {
      const ran = advanceWorld(run.world, land, run.civ.civYear, chunk, source)
      const head = run.world.queue[0]
      if (ran === 0 && !(head !== undefined && isLandRow(head) && head[0] < run.civ.civYear)) {
        break
      }
    }
    expect(run.world.landKey).toBe('frozen')
    expect(run.world.queue.filter(isLandRow).length).toBe(0)
    return worldDigest(run.world)
  }

  test('rows before it keep the old land, ticks after it run on the new one, and any split or wait gives one state', () => {
    const once = arc(Infinity, 0)
    expect(arc(1, 0)).toBe(once)
    expect(arc(1, 5)).toBe(once)
    expect(arc(7, 3)).toBe(once)
  }, TIMEOUT)
})
