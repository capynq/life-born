import { describe, expect, test } from 'bun:test'
import { civDigestOf, civStateOf } from '../src/features/civs'
import { civStampOf, touchCivs } from '../src/features/civs/events'
import { emptySwarmTables, SWARM_COLUMNS, SWARM_STALE_STEPS, swarmFrame, swarmRowsOf } from '../src/features/civs/swarmFrame'
import { CIV_ROW_COLUMNS, civFrame } from '../src/features/civs/frame'
import { CIV, STAGE, SWARM, TP } from '../src/systems/civ/config'
import { civDigest } from '../src/systems/civ/digest'
import { PATTERN } from '../src/systems/civ/patterns'
import { startPattern, stopPattern } from '../src/systems/civ/patternRun'
import { habitatsOf, ringOf } from '../src/systems/civ/ring'
import { abandonSwarm, swarmNow, visitSwarm } from '../src/systems/civ/swarm'
import { stepLights } from '../src/systems/civ/trade'
import type { Civ, CivWorld } from '../src/systems/civ/types'
import { claimLight, createWorld, curveOf, loseLight } from '../src/systems/civ/world'
import { SimHost } from '../src/worker/simHost'
import { SwarmTablesStore } from '../src/worker/swarmTables'
import type { FrameData } from '../src/worker/protocol'
import { WORLD_WAR_NAMES } from '../src/features/worlds/frame'
import { FIXTURE_COARSE, openSave, worldOf } from './helpers/civSim'
import { galaxyGraph, injectStarfaring, STEPS_PER_MIN } from './helpers/civGraph'
import { WAR_KIND } from '../src/systems/world/config'
import { createWorldState, worldDigest } from '../src/systems/world/state'
import { leapYear, newRun, tickByTick } from './helpers/worldRun'

const MYR = 1e6
const TIMEOUT = 300_000
const START = 45 * STEPS_PER_MIN

interface Rig {
  w: CivWorld
  civ: Civ
  home: number
  other: number
  year: number
}

function rig(capitals = 1): Rig & { civB: Civ } {
  const w = createWorld(1, galaxyGraph(1, 120), START)
  const civs = injectStarfaring(w, capitals === 1 ? [0] : [0, 60], w.civYear)
  const civ = civs[0]
  civ.P = 0.6
  civ.K = 0.6
  const home = civ.home
  let other = -1
  for (let s = 0; s < w.lights.count && other < 0; s++) {
    if (w.lights.civ[s] === civ.id && w.lights.light[s] !== home) {
      other = w.lights.light[s]
    }
  }
  return { w, civ, civB: civs[capitals - 1], home, other, year: w.civYear }
}

const visit = (r: Rig, light: number, year: number): number => visitSwarm(r.civ, r.w.lights, r.w.lights.slotOf[light], light, year)

describe('the start gates', () => {
  test('the home star of a starfaring civ starts 200 Myr after the leap at P 0.5 and K 0.4', () => {
    const r = rig()
    expect(visit(r, r.home, r.year + 199 * MYR)).toBe(0)
    expect(r.w.lights.swarmAt[r.home]).toBe(-1)
    r.civ.P = 0.45
    visit(r, r.home, r.year + 300 * MYR)
    expect(r.w.lights.swarmAt[r.home]).toBe(-1)
    r.civ.P = 0.6
    r.civ.K = 0.3
    visit(r, r.home, r.year + 300 * MYR)
    expect(r.w.lights.swarmAt[r.home]).toBe(-1)
    r.civ.K = 0.4
    visit(r, r.home, r.year + 200 * MYR)
    expect(r.w.lights.swarmAt[r.home]).toBe(r.year + 200 * MYR)
    expect(r.w.lights.swarm[r.home]).toBe(0)
  })

  test('the home star of an inward civ starts 100 Myr after it stayed home at P 0.4', () => {
    const r = rig()
    r.civ.stage = STAGE.inward
    r.civ.P = 0.39
    visit(r, r.home, r.year + 150 * MYR)
    expect(r.w.lights.swarmAt[r.home]).toBe(-1)
    r.civ.P = 0.4
    visit(r, r.home, r.year + 99 * MYR)
    expect(r.w.lights.swarmAt[r.home]).toBe(-1)
    visit(r, r.home, r.year + 100 * MYR)
    expect(r.w.lights.swarmAt[r.home]).toBe(r.year + 100 * MYR)
  })

  test('a settled light starts once held 300 Myr at share 0.6 with the home swarm at 0.5', () => {
    const r = rig()
    const t = r.w.lights
    const s = t.slotOf[r.other]
    t.share[s] = 0.9
    t.swarm[r.home] = 0.5
    t.swarmAt[r.home] = r.year
    visit(r, r.other, r.year + 299 * MYR)
    expect(t.swarmAt[r.other]).toBe(-1)
    t.share[s] = 0.59
    visit(r, r.other, r.year + 300 * MYR)
    expect(t.swarmAt[r.other]).toBe(-1)
    t.share[s] = 0.6
    t.swarm[r.home] = 0.49
    visit(r, r.other, r.year + 300 * MYR)
    expect(t.swarmAt[r.other]).toBe(-1)
    t.swarm[r.home] = 0.5
    visit(r, r.other, r.year + 300 * MYR)
    expect(t.swarmAt[r.other]).toBe(r.year + 300 * MYR)
  })
})

describe('the rates', () => {
  test('a tenth of the home star takes homeTenthMyr / P, and an inward civ goes at its own rate', () => {
    const r = rig()
    visit(r, r.home, r.year + 200 * MYR)
    const tenth = (SWARM.homeTenthMyr * MYR) / 0.6
    visit(r, r.home, r.year + 200 * MYR + tenth)
    expect(r.w.lights.swarm[r.home]).toBeCloseTo(0.1, 5)
    r.civ.stage = STAGE.inward
    r.civ.P = 0.5
    const before = r.w.lights.swarm[r.home]
    visit(r, r.home, r.year + 200 * MYR + tenth + (SWARM.inwardTenthMyr * MYR) / 0.5)
    expect(r.w.lights.swarm[r.home] - before).toBeCloseTo(0.1, 5)
  })

  test('a settled light gains lightRate times the home rate, times its richness', () => {
    const r = rig()
    const t = r.w.lights
    const s = t.slotOf[r.other]
    t.share[s] = 0.9
    t.swarm[r.home] = 0.5
    t.swarmAt[r.home] = r.year
    visit(r, r.other, r.year + 300 * MYR)
    visit(r, r.other, r.year + 300 * MYR + 10 * MYR)
    expect(t.swarm[r.other]).toBeCloseTo((0.1 * 0.6 * SWARM.lightRate * t.rich[s] * 10) / SWARM.homeTenthMyr, 5)
  })

  test('the swarm stops at 1, and production reads rich x (1 + 0.5 x swarm)', () => {
    const r = rig()
    const t = r.w.lights
    t.swarm[r.home] = 0.999
    t.swarmAt[r.home] = r.year
    expect(visit(r, r.home, r.year + 5000 * MYR)).toBe(1)
    const s = t.slotOf[r.home]
    r.civ.tradeCut = 1
    t.swarmAt[r.home] = r.year
    t.swarm[r.home] = 0.8
    t.stock[s] = 5
    const { p } = curveOf(r.w).get(t.count, t.linkCount)
    expect(p).toBe(1)
    stepLights(r.w, 0, r.year)
    const dMyr = 2_500_000 / 27 / 1e6
    expect(t.stock[s]).toBeCloseTo(5 + (t.rich[s] * (1 + SWARM.bonus * 0.8) - CIV.use * r.civ.useMul) * dMyr, 6)
  })
})

describe('the pauses', () => {
  const grown = (r: Rig): number => {
    visit(r, r.home, r.year + 200 * MYR)
    return r.w.lights.swarm[r.home]
  }

  test('a dark age holds the swarm still and the time of it is not made up', () => {
    const r = rig()
    grown(r)
    const at = r.year + 200 * MYR
    r.civ.pattern = PATTERN.darkAge
    visit(r, r.home, at + 100 * MYR)
    expect(r.w.lights.swarm[r.home]).toBe(0)
    expect(r.w.lights.swarmAt[r.home]).toBe(at + 100 * MYR)
    r.civ.pattern = -1
    visit(r, r.home, at + 110 * MYR)
    expect(r.w.lights.swarm[r.home]).toBeCloseTo((0.1 * 0.6 * 10) / SWARM.homeTenthMyr, 5)
  })

  test('a starfaring civ also stops in a civil war, the pulling back after an overreach and a waiting brink', () => {
    for (const set of [(c: Civ) => ((c.pattern = PATTERN.civilWar), (c.phase = 0)), (c: Civ) => ((c.pattern = PATTERN.overreach), (c.phase = 1)), (c: Civ) => (c.tpState[TP.brink] = 2)]) {
      const r = rig()
      grown(r)
      set(r.civ)
      visit(r, r.home, r.year + 300 * MYR)
      expect(r.w.lights.swarm[r.home]).toBe(0)
    }
    const r = rig()
    grown(r)
    r.civ.pattern = PATTERN.overreach
    r.civ.phase = 0
    visit(r, r.home, r.year + 300 * MYR)
    expect(r.w.lights.swarm[r.home]).toBeGreaterThan(0)
  })

  test('an inward civ stops in an uprising and not in a civil war, and a short settled light stops by itself', () => {
    const r = rig()
    r.civ.stage = STAGE.inward
    r.civ.P = 0.5
    visit(r, r.home, r.year + 100 * MYR)
    r.civ.pattern = PATTERN.inwardUprising
    visit(r, r.home, r.year + 200 * MYR)
    expect(r.w.lights.swarm[r.home]).toBe(0)
    r.civ.pattern = PATTERN.civilWar
    visit(r, r.home, r.year + 300 * MYR)
    expect(r.w.lights.swarm[r.home]).toBeGreaterThan(0)
    const q = rig()
    const t = q.w.lights
    t.share[t.slotOf[q.other]] = 0.9
    t.swarm[q.home] = 0.5
    t.swarmAt[q.home] = q.year
    visit(q, q.other, q.year + 300 * MYR)
    t.flags[t.slotOf[q.other]] |= 1
    visit(q, q.other, q.year + 400 * MYR)
    expect(t.swarm[q.other]).toBe(0)
  })
})

describe('derelicts and settlers', () => {
  function derelict(): Rig & { civB: Civ; left: number } {
    const r = rig(2)
    const t = r.w.lights
    t.swarm[r.other] = 0.5
    t.swarmAt[r.other] = r.year
    const left = r.year + 50 * MYR
    loseLight(r.w, r.other, left)
    return { ...r, left }
  }

  test('a light let go decays a tenth per 400 Myr, evaluated on read', () => {
    const r = derelict()
    const t = r.w.lights
    expect(t.swarmAt[r.other]).toBe(r.left)
    expect(swarmNow(t, r.other, r.left)).toBe(0.5)
    expect(swarmNow(t, r.other, r.left + 400 * MYR)).toBeCloseTo(0.4, 5)
    expect(swarmNow(t, r.other, r.left + 2000 * MYR)).toBe(0)
    expect(t.swarm[r.other]).toBe(0.5)
  })

  test('reading a derelict at any cadence changes no digest', () => {
    const a = derelict()
    const b = derelict()
    const host = new Int32Array(a.w.graph.n).fill(1)
    for (let year = a.left; year < a.left + 2000 * MYR; year += 7 * MYR) {
      swarmRowsOf(host, a.w, year)
      swarmNow(a.w.lights, a.other, year)
    }
    expect(civDigest(a.w)).toBe(civDigest(b.w))
    swarmRowsOf(host, b.w, b.left + 3 * MYR)
    expect(civDigest(a.w)).toBe(civDigest(b.w))
  })

  test('a settler takes what is left of a derelict, written at its own year, and a spent one starts over', () => {
    const r = derelict()
    const t = r.w.lights
    const at = r.left + 400 * MYR
    claimLight(r.w, r.civB, r.other, at)
    expect(t.swarm[r.other]).toBeCloseTo(0.4, 5)
    expect(t.swarmAt[r.other]).toBe(at)
    const s = derelict()
    claimLight(s.w, s.civB, s.other, s.left + 4000 * MYR)
    expect(s.w.lights.swarm[s.other]).toBe(0)
    expect(s.w.lights.swarmAt[s.other]).toBe(-1)
  })

  test('a light that held no swarm leaves none behind', () => {
    const r = rig()
    abandonSwarm(r.w.lights, r.other, r.year)
    expect(r.w.lights.swarmAt[r.other]).toBe(-1)
  })

  test('the digest covers a held swarm and a derelict one', () => {
    const r = rig()
    const base = civDigest(r.w)
    r.w.lights.swarmAt[r.home] = r.year
    const begun = civDigest(r.w)
    expect(begun).not.toBe(base)
    r.w.lights.swarm[r.home] = 0.25
    expect(civDigest(r.w)).not.toBe(begun)
  })
})

describe('swarmHalf', () => {
  test('fires once for each crossing of one half, on any light', () => {
    const r = rig(2)
    const seen: { light: number; year: number }[] = []
    r.w.sink = (kind, _civ, year, a) => {
      if (kind === 'swarmHalf') {
        seen.push({ light: a, year })
      }
    }
    const t = r.w.lights
    t.swarm[r.home] = 0.499
    t.swarmAt[r.home] = r.year
    t.swarm[r.other] = 0.3
    t.swarmAt[r.other] = r.year
    stepLights(r.w, 0, r.year + 100 * MYR)
    stepLights(r.w, 1, r.year + 200 * MYR)
    expect(seen.map((e) => e.light)).toEqual([r.home])
    loseLight(r.w, r.home, r.year + 200 * MYR)
    claimLight(r.w, r.civB, r.home, r.year + 1000 * MYR)
    expect(t.swarm[r.home]).toBeLessThan(0.5)
    stepLights(r.w, 2, r.year + 20000 * MYR)
    expect(seen.map((e) => e.light).filter((l) => l === r.home)).toEqual([r.home, r.home])
  })
})

describe('the home ring', () => {
  const sinceLeap = (civ: Civ, year: number): number => ringOf(civ, year)

  test('is (year - leap) / 300 Myr, clamped, and twice as fast for an inward civ', () => {
    const r = rig()
    expect(sinceLeap(r.civ, r.year)).toBe(0)
    expect(sinceLeap(r.civ, r.year + 150 * MYR)).toBeCloseTo(0.5, 9)
    expect(sinceLeap(r.civ, r.year + 900 * MYR)).toBe(1)
    r.civ.stage = STAGE.inward
    expect(sinceLeap(r.civ, r.year + 75 * MYR)).toBeCloseTo(0.5, 9)
    expect(habitatsOf(ringOf(r.civ, r.year + 75 * MYR))).toBe(6)
    expect(habitatsOf(1)).toBe(12)
  })

  test('stands still in a dark age, banked at its start and its end', () => {
    const r = rig()
    startPattern(r.w, r.civ, PATTERN.darkAge, r.year + 60 * MYR)
    const frozen = ringOf(r.civ, r.year + 60 * MYR)
    expect(frozen).toBeCloseTo(0.2, 9)
    expect(ringOf(r.civ, r.year + 1000 * MYR)).toBeCloseTo(0.2, 9)
    stopPattern(r.w, r.civ, r.year + 160 * MYR)
    expect(ringOf(r.civ, r.year + 160 * MYR)).toBeCloseTo(0.2, 9)
    expect(ringOf(r.civ, r.year + 220 * MYR)).toBeCloseTo(0.4, 9)
  })
})

describe('the war rows', () => {
  test('keep the last region taken and its year, and ship before the fought region and the attacker', () => {
    expect(WORLD_WAR_NAMES.slice(-4)).toEqual(['push', 'pushAt', 'fought', 'attacker'])
    let fought = 0
    for (const seed of [1, 2]) {
      const run = newRun('temperate', seed)
      tickByTick(run, leapYear('temperate', seed) + 1, () => {
        for (const w of run.world.wars) {
          if (w.gainedA + w.gainedB === 0) {
            expect(w.push).toBe(-1)
            expect(w.pushAt).toBe(-1)
          } else {
            fought++
            expect(w.push).toBeGreaterThanOrEqual(0)
            expect(w.pushAt).toBeGreaterThanOrEqual(w.start)
            expect(w.pushAt).toBeLessThanOrEqual(Math.max(run.world.year, run.world.warAt ?? -1))
          }
        }
      })
    }
    expect(fought).toBeGreaterThan(0)
  }, 120_000)

  test('are covered by the world digest', () => {
    const s = createWorldState(1, 1)
    s.wars.push({ a: 1, b: 2, kind: WAR_KIND.border, start: 100, end: 200, gainedA: 0, gainedB: 0, fellA: 0, fellB: 0, push: -1, pushAt: -1, fought: -1, attacker: 1 })
    expect(s.wars[0].push).toBe(-1)
    const before = worldDigest(s)
    s.wars[0].push = 5
    s.wars[0].pushAt = 150
    const moved = worldDigest(s)
    expect(moved).not.toBe(before)
    s.wars[0].pushAt = 160
    const later = worldDigest(s)
    expect(later).not.toBe(moved)
    s.wars[0].fought = 7
    const fought = worldDigest(s)
    expect(fought).not.toBe(later)
    s.wars[0].attacker = 2
    expect(worldDigest(s)).not.toBe(fought)
  })
})

describe('the swarm table in the sim', () => {
  function begun(): { host: SimHost; w: CivWorld; homes: number[] } {
    const host = openSave(FIXTURE_COARSE)
    host.region.step()
    const w = worldOf(host)
    w.lights.swarmAt.fill(-1)
    const homes: number[] = []
    for (const id of w.live) {
      const civ = w.civs[id]
      if (civ.stage === STAGE.starfaring && civ.parent < 0 && civ.slot >= 0 && w.lights.owner[civ.home] === civ.id && homes.length < 3) {
        w.lights.swarm[civ.home] = 0.3 + 0.1 * homes.length
        w.lights.swarmAt[civ.home] = w.civYear
        civ.ring = 0.25
        civ.ringAt = w.civYear
        homes.push(civ.home)
      }
    }
    expect(homes.length).toBeGreaterThan(0)
    return { host, w, homes }
  }

  test('goes out on a new stamp only when rebuilt, and at least every 30 steps', () => {
    const { host, w, homes } = begun()
    const { region } = host
    const first = swarmFrame(region)
    expect(first.civSwarmStamp).toBeGreaterThan(0)
    expect(first.civSwarms.length).toBe(homes.length * SWARM_COLUMNS)
    const state = civStateOf(region)
    for (let k = 0; k < homes.length; k++) {
      const row = first.civSwarms.subarray(k * SWARM_COLUMNS, (k + 1) * SWARM_COLUMNS)
      const light = w.graph.sys.indexOf(row[0])
      expect(homes).toContain(light)
      expect(row[1]).toBe(state.host[light])
      expect(row[2]).toBeCloseTo(w.lights.swarm[light], 6)
      expect(row[3]).toBe(w.lights.owner[light])
    }
    const again = swarmFrame(region)
    expect(again.civSwarmStamp).toBe(first.civSwarmStamp)
    expect(again.civSwarms.length).toBe(0)
    touchCivs(region)
    expect(civStampOf(region)).toBeGreaterThan(0)
    const moved = swarmFrame(region)
    expect(moved.civSwarmStamp).toBe(first.civSwarmStamp + 1)
    expect(moved.civSwarms.length).toBe(first.civSwarms.length)
    for (let i = 0; i < SWARM_STALE_STEPS; i++) {
      region.step()
    }
    expect(swarmFrame(region).civSwarmStamp).toBeGreaterThan(moved.civSwarmStamp)
  }, TIMEOUT)

  test('the page keeps the last table until a new stamp, and an empty new table clears it', () => {
    const store = new SwarmTablesStore()
    const frame = (stamp: number, rows: number[]): FrameData => ({ ...emptySwarmTables(), civSwarmStamp: stamp, civSwarms: Float64Array.from(rows) }) as unknown as FrameData
    store.take(frame(1, [1, 2, 0.5, 3, 4]))
    expect(Array.from(store.rows)).toEqual([1, 2, 0.5, 3, 4])
    store.take(frame(1, []))
    expect(store.rows.length).toBe(5)
    store.take(frame(2, []))
    expect(store.rows.length).toBe(0)
  })

  test('a home civ ships its ring in the civ rows, a civ with no home world none', () => {
    const { host, w, homes } = begun()
    const rows = civFrame(host.region).civRows
    const light = homes[0]
    const civ = w.civs[w.lights.owner[light]]
    let seen = false
    for (let o = 0; o < rows.length; o += CIV_ROW_COLUMNS) {
      if (rows[o] === civ.id) {
        seen = true
        expect(rows[o + 24]).toBeCloseTo(ringOf(civ, w.civYear), 9)
        expect(rows[o + 24]).toBeGreaterThanOrEqual(0.25)
      }
    }
    expect(seen).toBe(true)
  }, TIMEOUT)

  test('a resume in the middle of a build equals the uninterrupted run, swarms included', () => {
    const straight = begun()
    const live = begun()
    const total = 400
    for (let i = 0; i < total; i++) {
      straight.host.region.step()
    }
    for (let i = 0; i < 150; i++) {
      live.host.region.step()
    }
    const save = live.host.takeSave(0)
    const resumed = new SimHost({ seed: live.host.region.seed, threads: 0, resume: { snapshot: save.snapshot, host: save.host } })
    while (resumed.region.steps < straight.host.region.steps) {
      resumed.region.step()
    }
    const w = worldOf(resumed)
    expect(Array.from(w.lights.swarm.subarray(0, w.graph.n)).some((v) => v > 0.3)).toBe(true)
    expect(civDigestOf(resumed.region)).toBe(civDigestOf(straight.host.region))
  }, TIMEOUT)
})
