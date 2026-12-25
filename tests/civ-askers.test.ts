import { describe, expect, test } from 'bun:test'
import { HandWiring, type HandWiringDeps } from '../src/app/handWiring'
import type { SimEvent } from '../src/engine/events'
import { CIV_ASK_COLUMNS, CIV_FLAG, CIV_ROW_COLUMNS, civDigestOf, civFrame } from '../src/features/civs'
import { WORLD_ROW_COLUMNS, WORLD_ROW_NAMES, worldFrame } from '../src/features/worlds/frame'
import { touchWorlds, worldsStateOf } from '../src/features/worlds/state'
import { rowsOf } from '../src/features/civs/frame'
import { TWILIGHT_YEARS, WAR_YEARS } from '../src/features/civs/types'
import { bodyStateHash } from '../src/sim/stateHash'
import { askByKey, mayAsk, watchWorld } from '../src/systems/civ/askers'
import { BRINK_CAUSE, CIV, END, KEY, STAGE, TP } from '../src/systems/civ/config'
import { civDigest } from '../src/systems/civ/digest'
import { brink, endCiv, endDates } from '../src/systems/civ/ends'
import { flipLight, queueFound } from '../src/systems/civ/hooks'
import { advance, enqueueCommand } from '../src/systems/civ/loop'
import { PATTERN } from '../src/systems/civ/patterns'
import { queueBreakaway } from '../src/systems/civ/split'
import { triggerTp } from '../src/systems/civ/turns'
import type { Civ, CivWorld } from '../src/systems/civ/types'
import { STOCK_CAP } from '../src/systems/civ/vars'
import { claimLight, createWorld, pushKey } from '../src/systems/civ/world'
import type { StampedCommand } from '../src/engine/commands'
import { SimHost } from '../src/worker/simHost'
import { galaxyGraph, injectStarfaring } from './helpers/civGraph'
import { FIXTURE_600, foundTestCivs, loadRecord, openSave, settle, worldOf } from './helpers/civSim'

const TIMEOUT = 300_000
const GRAPH = galaxyGraph(7, 300, 60)

function found(w: CivWorld, light: number): Civ {
  queueFound(w, { light, slot: 0, run: 1, ice: false }, w.civYear)
  advance(w, w.civYear + 1)
  return w.civs[w.civs.length - 1]
}

const asksOf = (w: CivWorld, civ: Civ): number[] => w.asks.filter((a) => a.civ === civ.id).map((a) => a.tp)

function openTp(w: CivWorld, civ: Civ, tp: number): void {
  triggerTp(w, civ, tp, w.civYear)
  advance(w, w.civYear + 3)
  expect(civ.tpState[tp]).toBe(2)
}

/* The page's hand over these rows, as far as a turning point reads them. */
function handOver(rows: Float64Array): HandWiring {
  const civs = new Map<number, { flags: number }>()
  for (let o = 0; o < rows.length; o += CIV_ROW_COLUMNS) {
    civs.set(rows[o], { flags: rows[o + 12] })
  }
  return new HandWiring({ seed: 1, client: {}, restored: undefined, log: { entries: [] }, civs: { civs } } as unknown as HandWiringDeps)
}

describe('who may ask', () => {
  test('the key earns nothing: only the people of a saved home world pays a spark for its turning points', () => {
    const w = createWorld(1, GRAPH, 0)
    const peoples = injectStarfaring(w, [0, 40, 80, 120, 160, 200, 240, 280], w.civYear)
    const turns = (hand: HandWiring): void => {
      for (const civ of peoples) {
        for (const tp of [TP.crisis, TP.brink]) {
          hand.noteEvent({ type: 'civTurn', civ: civ.id, year: 1, tp, option: 0 } as SimEvent)
        }
      }
    }
    for (const civ of peoples) {
      askByKey(w, civ.id, true)
    }
    const keyed = handOver(rowsOf({ host: new Int32Array(GRAPH.n) }, w))
    turns(keyed)
    expect(peoples.every((civ) => mayAsk(w, civ.id))).toBe(true)
    expect(keyed.earn.sparks).toBe(0)
    watchWorld(w, GRAPH.sys[peoples[0].home], peoples[0].slot, true)
    const saved = handOver(rowsOf({ host: new Int32Array(GRAPH.n) }, w))
    turns(saved)
    expect(saved.earn.earned).toEqual([`tp:${peoples[0].id}.${TP.crisis}`, `tp:${peoples[0].id}.${TP.brink}`])
  })

  test('nobody is in the set until a world is saved or a key pressed', () => {
    const w = createWorld(1, GRAPH, 0)
    const civ = found(w, 0)
    expect(w.askers).toBeUndefined()
    expect(mayAsk(w, civ.id)).toBe(false)
  })

  test('a saved world turns on the people there and the one that rises later; an ended one leaves the set', () => {
    const w = createWorld(1, GRAPH, 0)
    const first = found(w, 0)
    watchWorld(w, GRAPH.sys[0], 0, true)
    expect(mayAsk(w, first.id)).toBe(true)
    endCiv(w, first, w.civYear, END.faded, true)
    expect(w.askers?.has(first.id)).toBe(false)
    expect(mayAsk(w, found(w, 0).id)).toBe(true)
  })

  test('the key turns any people on, shows what is open and takes it back; a repeated civWatch does not undo it', () => {
    const w = createWorld(1, GRAPH, 0)
    const [civ] = injectStarfaring(w, [0], w.civYear)
    openTp(w, civ, TP.crisis)
    expect(w.asks).toEqual([])
    askByKey(w, civ.id, true)
    expect(asksOf(w, civ)).toEqual([TP.crisis])
    expect(w.asks[0].deadline).toBe(civ.tpOpen[TP.crisis] + CIV.deadline)
    askByKey(w, civ.id, false)
    expect(w.asks).toEqual([])
    watchWorld(w, GRAPH.sys[0], 0, true)
    expect(asksOf(w, civ)).toEqual([TP.crisis])
    askByKey(w, civ.id, false)
    watchWorld(w, GRAPH.sys[0], 0, true)
    expect(mayAsk(w, civ.id)).toBe(false)
    expect(w.asks).toEqual([])
    askByKey(w, 999, true)
    expect(mayAsk(w, 999)).toBe(false)
  })

  test('letting a world go turns its people off unless the key turned them on', () => {
    const w = createWorld(1, GRAPH, 0)
    const saved = found(w, 0)
    const keyed = found(w, 5)
    for (const civ of [saved, keyed]) {
      watchWorld(w, GRAPH.sys[civ.home], 0, true)
    }
    askByKey(w, keyed.id, true)
    for (const civ of [saved, keyed]) {
      watchWorld(w, GRAPH.sys[civ.home], 0, false)
    }
    expect(mayAsk(w, saved.id)).toBe(false)
    expect(mayAsk(w, keyed.id)).toBe(true)
  })

  test('a breakaway starts off, whatever its parent', () => {
    const w = createWorld(1, GRAPH, 0)
    const [parent] = injectStarfaring(w, [0], w.civYear)
    watchWorld(w, GRAPH.sys[0], 0, true)
    askByKey(w, parent.id, true)
    const cluster: number[] = []
    for (let light = 1; light < w.graph.n && cluster.length < 5; light++) {
      if (w.lights.owner[light] < 0) {
        claimLight(w, parent, light, w.civYear)
        cluster.push(light)
      }
    }
    queueBreakaway(w, parent, cluster, w.civYear)
    advance(w, w.civYear + 1)
    const child = w.civs[w.civs.length - 1]
    expect(child.parent).toBe(parent.id)
    expect(mayAsk(w, child.id)).toBe(false)
  })

  test('an end is fixed only for a people that has endured: at its dusk, and it does end then', () => {
    const w = createWorld(1, GRAPH, 0)
    const [civ] = injectStarfaring(w, [0], w.civYear)
    civ.dusk = w.civYear + 20e6
    pushKey(w, civ.dusk, KEY.dusk, civ.id)
    expect(endDates(w).has(civ.id)).toBe(false)
    civ.endured = 1
    civ.tpCount = 3
    expect(endDates(w).get(civ.id)).toBe(civ.dusk)
    advance(w, civ.dusk + 1)
    expect(civ.stage).toBe(STAGE.ended)
  })

  test('the row carries how each people stands, from values set by hand', () => {
    const w = createWorld(1, GRAPH, 0)
    const peoples = injectStarfaring(w, [0, 40, 80, 120, 160], w.civYear)
    const [near, edge, young, doomed, gone] = peoples
    w.civYear = 5e9
    for (const civ of peoples) {
      civ.lights = 1
    }
    pushKey(w, w.civYear + TWILIGHT_YEARS - 1, KEY.dusk, near.id)
    pushKey(w, w.civYear + TWILIGHT_YEARS, KEY.dusk, edge.id)
    young.stage = STAGE.spacefaring
    pushKey(w, w.civYear + 1e6, KEY.dusk, young.id)
    doomed.stage = STAGE.inward
    doomed.endured = 1
    pushKey(w, w.civYear + 40e6, KEY.dusk, doomed.id)
    pushKey(w, w.civYear + 7e6, KEY.fade, doomed.id)
    near.K = 0.1
    near.P = 0.2
    edge.K = 1
    edge.P = 0.8
    young.K = 0.1
    young.P = 0.2
    const t = w.lights
    for (let s = 0; s < t.count; s++) {
      t.stock[s] = t.civ[s] === near.id ? STOCK_CAP : 0
    }
    endCiv(w, gone, w.civYear, END.faded, true)
    askByKey(w, gone.id, true)
    expect(mayAsk(w, gone.id)).toBe(false)

    const rows = rowsOf({ host: new Int32Array(GRAPH.n) }, w, new Set([near.id]))
    const row = (civ: Civ): Float64Array => {
      for (let o = 0; o < rows.length; o += CIV_ROW_COLUMNS) {
        if (rows[o] === civ.id) {
          return rows.subarray(o, o + CIV_ROW_COLUMNS)
        }
      }
      throw new Error('no row')
    }
    const flagged = (flag: number): number[] => peoples.slice(0, 4).filter((civ) => (row(civ)[12] & flag) !== 0).map((civ) => civ.id)
    expect(flagged(CIV_FLAG.twilight)).toEqual([near.id, doomed.id])
    expect(flagged(CIV_FLAG.sunEnds)).toEqual([near.id])
    expect(flagged(CIV_FLAG.endured)).toEqual([doomed.id])
    expect(row(near)[30]).toBe(-1)
    expect(row(doomed)[30]).toBe(7e6)
    expect(row(near)[28]).toBeGreaterThan(0)
    expect(row(near)[29]).toBeGreaterThan(0)
    expect(row(edge)[28]).toBeLessThan(0)
    expect(row(edge)[29]).toBeLessThan(0)
    expect([row(young)[28], row(young)[29]]).toEqual([0, 0])
  })

  test('a dusk that falls before the stars shows again as its retry nears', () => {
    const w = createWorld(1, GRAPH, 0)
    const [civ] = injectStarfaring(w, [0], w.civYear)
    civ.stage = STAGE.spacefaring
    civ.dusk = w.civYear
    brink(w, civ, civ.dusk, BRINK_CAUSE.dusk)
    civ.stage = STAGE.starfaring
    w.civYear = civ.dusk + 1
    expect(rowsOf({ host: new Int32Array(GRAPH.n) }, w)[12] & CIV_FLAG.twilight).toBe(CIV_FLAG.twilight)
  })

  test('the key, left unanswered, gives the digest of a run nobody asked', () => {
    const run = (keys: boolean): { digest: string; asked: number } => {
      const w = createWorld(3, GRAPH, 0)
      injectStarfaring(w, [0, 40, 80, 120], w.civYear)
      let asked = 0
      w.sink = (kind, civ, year) => {
        asked = Math.max(asked, w.asks.length)
        if (keys && kind === 'tpOpen') {
          enqueueCommand(w, { type: 'civMayAsk', civ, on: true }, year)
        }
      }
      if (keys) {
        for (const civ of w.civs) {
          enqueueCommand(w, { type: 'civMayAsk', civ: civ.id, on: true }, w.civYear)
        }
      }
      advance(w, w.civYear + 400e6)
      return { digest: civDigest(w), asked }
    }
    const plain = run(false)
    const asking = run(true)
    expect(asking.asked).toBeGreaterThan(0)
    expect(asking.digest).toBe(plain.digest)
  }, 60_000)
})

function plainTo(host: SimHost, steps: number): void {
  while (host.region.steps < steps) {
    host.region.step()
  }
}

/* A universe with a breakaway whose crisis is about to open. The model is poked directly, so a replay pokes it again at the same steps; only the key goes through the command log. */
function withBreakaway(): { host: SimHost; child: number } {
  const host = openSave(FIXTURE_600)
  foundTestCivs(host, 6)
  plainTo(host, host.region.steps + 3)
  settle(host)
  const w = worldOf(host)
  const parent = w.civs[0]
  const cluster: number[] = []
  for (let j = 0; j < w.graph.n && cluster.length < 6; j++) {
    if (w.graph.open[j] === 1 && w.lights.owner[j] < 0 && w.inbound[j] < 0) {
      claimLight(w, parent, j, w.civYear)
      cluster.push(j)
    }
  }
  queueBreakaway(w, parent, cluster, w.civYear)
  plainTo(host, host.region.steps + 6)
  const child = w.civs[w.civs.length - 1]
  expect(child.parent).toBe(parent.id)
  triggerTp(w, child, TP.crisis, w.civYear)
  return { host, child: child.id }
}

function outcome(host: SimHost): string {
  settle(host)
  const w = worldOf(host)
  return `${host.region.steps}|${bodyStateHash(host.region.bodies)}|${civDigestOf(host.region)}|${JSON.stringify([...(w.askers ?? [])])}|${JSON.stringify(w.asks)}`
}

function frameOf(host: SimHost, civ: number): { flags: number; asks: number[] } {
  const t = civFrame(host.region)
  let flags = -1
  for (let o = 0; o < t.civRows.length; o += CIV_ROW_COLUMNS) {
    if (t.civRows[o] === civ) {
      flags = t.civRows[o + 12]
    }
  }
  const asks: number[] = []
  for (let o = 0; o < t.civAsks.length; o += CIV_ASK_COLUMNS) {
    if (t.civAsks[o] === civ) {
      asks.push(t.civAsks[o + 1])
    }
  }
  return { flags, asks }
}

describe('what the card may say', () => {
  test('the second phase of a pattern is flagged, its first and no pattern are not', () => {
    const w = createWorld(1, GRAPH, 0)
    const [civ] = injectStarfaring(w, [0], w.civYear)
    const after = (pattern: number, phase: number): boolean => {
      civ.pattern = pattern
      civ.phase = phase
      return (rowsOf({ host: new Int32Array(GRAPH.n) }, w)[12] & CIV_FLAG.after) !== 0
    }
    expect([after(PATTERN.darkAge, 0), after(PATTERN.darkAge, 1), after(-1, 1)]).toEqual([false, true, false])
  })

  test('a star taken by force sets two peoples at war, for a while and while both live', () => {
    const host = openSave(FIXTURE_600)
    foundTestCivs(host, 40, 3)
    settle(host)
    const w = worldOf(host)
    const [loser, taker, other] = w.live.map((id) => w.civs[id])
    const foes = (): number[] => {
      w.civYear += 1
      const rows = civFrame(host.region).civRows
      const by = new Map<number, number>()
      for (let o = 0; o < rows.length; o += CIV_ROW_COLUMNS) {
        by.set(rows[o], rows[o + 31])
      }
      return [loser, taker, other].map((civ) => by.get(civ.id)!)
    }
    const taken = loser.home
    expect(claimLight(w, loser, taken, w.civYear)).toBe(true)
    expect(foes()).toEqual([-1, -1, -1])
    flipLight(w, taken, taker.id, w.civYear)
    expect(foes()).toEqual([taker.id, loser.id, -1])
    w.civYear += WAR_YEARS
    expect(foes()).toEqual([-1, -1, -1])
    flipLight(w, taken, loser.id, w.civYear)
    expect(foes()).toEqual([taker.id, loser.id, -1])
    endCiv(w, taker, w.civYear, END.faded, true)
    w.civYear += 1
    const rows = civFrame(host.region).civRows
    for (let o = 0; o < rows.length; o += CIV_ROW_COLUMNS) {
      expect(rows[o + 31]).toBe(-1)
    }
  })

  test('a war of countries is told only while their world is in its home stages', () => {
    const host = openSave(FIXTURE_600)
    foundTestCivs(host, 4, 3)
    settle(host)
    const state = worldsStateOf(host.region)
    const world = state.records[0].world
    world.wars = [{ a: 0, b: 1, kind: 0, start: 0, end: 1e12, gainedA: 0, gainedB: 0, fellA: 0, fellB: 0, push: -1, pushAt: -1, fought: -1, attacker: 0 }]
    const told = (stage: number): number => {
      world.stage = stage
      touchWorlds(state)
      const rows = worldFrame(host.region).worldRows
      expect(rows.length).toBe(state.records.length * WORLD_ROW_COLUMNS)
      return rows[WORLD_ROW_NAMES.indexOf('wars')]
    }
    expect([told(STAGE.settled), told(STAGE.spacefaring), told(STAGE.starfaring), told(STAGE.inward)]).toEqual([1, 1, 0, 0])
  })
})

describe('the key in the sim', () => {
  test('a long run stops for a people turned on by the key alone', () => {
    const host = openSave(FIXTURE_600)
    foundTestCivs(host, 40, 3)
    settle(host)
    const civ = host.region.civ!
    const w = worldOf(host)
    for (const id of w.live) {
      host.region.enqueueAt({ type: 'civMayAsk', civ: id, on: true }, civ.year())
    }
    civ.runHeld!(civ.year() + 1)
    expect(w.watch.size).toBe(0)
    expect(w.asks).toEqual([])
    let to = 0
    for (let i = 0; i < 3000 && w.asks.length === 0; i++) {
      to = civ.yearAt(host.region.steps + 1)!
      civ.runHeld!(to)
      if (w.asks.length === 0) {
        host.region.step()
      }
    }
    expect(w.asks.length).toBeGreaterThan(0)
    expect(civ.year()).toBeLessThan(to)
  }, TIMEOUT)

  test('an asking breakaway with an open ask resumes and replays from the command log exactly', () => {
    const run = (resume: boolean): { host: SimHost; child: number; end: number } => {
      const set = withBreakaway()
      let host = set.host
      const civ = host.region.civ!
      host.region.enqueueAt({ type: 'civMayAsk', civ: set.child, on: true }, civ.year())
      const limit = host.region.steps + 50
      while (worldOf(host).asks.length === 0 && host.region.steps < limit) {
        const loop = host.region.civ!
        loop.runHeld!(loop.yearAt(host.region.steps + 1)!)
        if (worldOf(host).asks.length === 0) {
          host.region.step()
        }
      }
      const open = frameOf(host, set.child)
      expect(open.asks).toEqual([TP.crisis])
      expect(open.flags & (CIV_FLAG.mayAsk | CIV_FLAG.asking)).toBe(CIV_FLAG.mayAsk | CIV_FLAG.asking)
      if (resume) {
        const save = host.takeSave(0)
        host = new SimHost({ seed: host.region.seed, threads: 0, resume: { snapshot: save.snapshot, host: save.host } })
        expect(frameOf(host, set.child)).toEqual(open)
      }
      const end = host.region.steps + 30
      plainTo(host, end)
      return { host, child: set.child, end }
    }
    const straight = run(false)
    const resumed = run(true)
    const expected = outcome(straight.host)
    expect(outcome(resumed.host)).toBe(expected)
    const child = worldOf(straight.host).civs[straight.child]
    expect(child.tpState[TP.crisis]).toBe(3)

    const fixtureLog = loadRecord(FIXTURE_600).snapshot.commandLog.length
    const log: StampedCommand[] = straight.host.region.commandLog.slice(fixtureLog)
    expect(log.map((entry) => entry.command.type)).toContain('civMayAsk')
    const replay = withBreakaway()
    replay.host.region.scheduleCommands(log)
    plainTo(replay.host, straight.end)
    expect(outcome(replay.host)).toBe(expected)
  }, TIMEOUT)
})
