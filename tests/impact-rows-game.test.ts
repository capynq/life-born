import { describe, expect, test } from 'bun:test'
import { GAME_SIM } from '../src/config'
import type { SimEvent } from '../src/engine/events'
import type { Region } from '../src/engine/region'
import { handPreview, handStateOf } from '../src/features/hand'
import { planetLedger } from '../src/features/planetSystems'
import { bombardSystem } from '../src/features/planetSystems/bombard'
import { recordOf } from '../src/features/planetSystems/record'
import { HOST_KINDS } from '../src/features/planetSystems/types'
import { stepsToFire, type FoldClock } from '../src/systems/foldStep'
import { IMPACT_COL, IMPACT_COLUMNS, IMPACT_FLAG, ImpactTablesStore } from '../src/worker/impactTables'
import { ImpactWatch } from '../src/worker/impactWatch'
import { SimHost } from '../src/worker/simHost'

const DT = GAME_SIM.dt
const TIMEOUT = 600_000
const FOLD_STEPS = 30
const REFRESH_EVERY = [7, 29]
const LONG = process.env.LONG_GOLDEN === '1'
const FOLD_SEEDS = LONG ? [1, 2, 3] : [1]
const FOLD_SPAN = LONG ? 9000 : 3000
const PAGE_RUNS = LONG ? [[1, 1, 5000], [2, 3, 3000], [3, 7, 2500]] : [[2, 3, 800]]
const SWEEP_TICKS = LONG ? 6000 : 1500
const MIN_LANDINGS = LONG ? 200 : 20
const MIN_PROMISED = LONG ? 100 : 10
const MIN_REPOINTED = LONG ? 4000 : 100

interface Row {
  key: number
  bin: number
  slot: number
  tier: number
  shower: boolean
  shielded: boolean
  hitStep: number
}

type Impact = Extract<SimEvent, { type: 'planetImpact' }>

function bangedHost(seed: number, options: { maxStepsPerTick?: number } = {}): SimHost {
  const host = new SimHost({ seed, threads: 0, ...options })
  host.handle({ type: 'command', command: { type: 'bang' } })
  return host
}

function hostIds(region: Region): number[] {
  const out: number[] = []
  for (let i = 0; i < region.bodies.count; i++) {
    if (HOST_KINDS.includes(region.bodies.kind[i]) && recordOf(region, region.bodies.id[i]) !== undefined) {
      out.push(region.bodies.id[i])
    }
  }
  return out
}

function clockOf(region: Region): FoldClock {
  return { steps: region.steps, time: region.time, epoch: region.epochTime(), acc: region.scheduler.accumulatorOf(bombardSystem.id) }
}

function rowsOf(watch: ImpactWatch): Row[] {
  const out: Row[] = []
  for (let k = 0; k < watch.count; k++) {
    const o = k * IMPACT_COLUMNS
    const flags = watch.rows[o + IMPACT_COL.flags]
    out.push({
      key: watch.rows[o + IMPACT_COL.key],
      bin: watch.rows[o + IMPACT_COL.bin],
      slot: watch.rows[o + IMPACT_COL.slot],
      tier: watch.rows[o + IMPACT_COL.tier],
      shower: (flags & IMPACT_FLAG.shower) !== 0,
      shielded: (flags & IMPACT_FLAG.shielded) !== 0,
      hitStep: watch.rows[o + IMPACT_COL.hitStep],
    })
  }
  return out
}

function storeRows(store: ImpactTablesStore): Row[] {
  return Array.from({ length: store.count }, (_, k) => ({
    key: store.field(k, 'key'),
    bin: store.field(k, 'bin'),
    slot: store.field(k, 'slot'),
    tier: store.field(k, 'tier'),
    shower: (store.field(k, 'flags') & IMPACT_FLAG.shower) !== 0,
    shielded: (store.field(k, 'flags') & IMPACT_FLAG.shielded) !== 0,
    hitStep: store.field(k, 'hitStep'),
  }))
}

const sig = (r: { slot: number; tier: number; bin: number; shower: boolean }): string => `${r.slot}|${r.tier}|${r.bin}|${r.shower ? 1 : 0}`
const sigOfEvent = (e: Impact): string => sig({ slot: e.index, tier: e.tier, bin: e.bin, shower: e.shower })
const hitCode = (r: { slot: number; tier: number; bin: number }): number => (r.bin + 1) * 16 + (r.tier === 4 ? 8 : 0) + r.slot
const impactsOf = (events: SimEvent[], hostId?: number): Impact[] => events.filter((e): e is Impact => e.type === 'planetImpact' && (hostId === undefined || e.hostId === hostId))

/* The unshielded rows of any host in the region, as a throwaway watch reads them, with the first one at least `ahead` steps away. */
function nextFall(region: Region, ahead: number): { hostId: number; rows: Row[]; first: Row } | null {
  const probe = new ImpactWatch()
  let best: { hostId: number; rows: Row[]; first: Row } | null = null
  for (const hostId of hostIds(region)) {
    probe.set(hostId, null, false)
    probe.refresh(region)
    const rows = rowsOf(probe).filter((r) => !r.shielded)
    for (const r of rows) {
      if (r.hitStep >= region.steps + ahead && (best === null || r.hitStep < best.first.hitStep)) {
        best = { hostId, rows, first: r }
      }
    }
  }
  return best
}

interface FoldRun {
  folds: number
  hostFolds: number
  landings: number
  tier4: number
  showers: number
  planetLost: number
  eventMismatch: number
  hitMismatch: number
  ledgerMismatch: number
  strayEvents: number
  staleRows: number[]
  staleMissing: number[]
  staleWrongStep: number[]
}

/* Every fold step of the real game region from the bang: a throwaway watch on every host the step before the fold (a watch that started one step earlier), plus persistent watches refreshed every 7th and 29th step, against the planetImpact events, the ledger and every record.hit change of that step. */
function foldRun(seed: number, steps: number): FoldRun {
  const host = bangedHost(seed)
  const { region } = host
  const fresh = new ImpactWatch()
  const pools = REFRESH_EVERY.map(() => new Map<number, ImpactWatch>())
  const run: FoldRun = { folds: 0, hostFolds: 0, landings: 0, tier4: 0, showers: 0, planetLost: 0, eventMismatch: 0, hitMismatch: 0, ledgerMismatch: 0, strayEvents: 0, staleRows: [], staleMissing: [], staleWrongStep: [] }
  REFRESH_EVERY.forEach(() => {
    run.staleRows.push(0)
    run.staleMissing.push(0)
    run.staleWrongStep.push(0)
  })
  for (let s = 0; s < steps; s++) {
    const ids = hostIds(region)
    REFRESH_EVERY.forEach((every, p) => {
      if (s % every !== 0) {
        return
      }
      for (const id of ids) {
        let watch = pools[p].get(id)
        if (watch === undefined) {
          watch = new ImpactWatch()
          watch.set(id, 0, false)
          pools[p].set(id, watch)
        }
        watch.refresh(region)
      }
    })
    const fires = stepsToFire(clockOf(region), DT) === 0
    const due = new Map<number, Row[]>()
    const hitBefore = new Map<number, number>()
    const maskBefore = new Map<number, number>()
    const ledgerBefore = planetLedger(region)?.impacts ?? 0
    const timeBefore = region.time
    if (fires) {
      run.folds++
      for (const id of ids) {
        fresh.set(id, 0, false)
        fresh.refresh(region)
        const rows = rowsOf(fresh)
        expect(rows.length).toBeLessThanOrEqual(24)
        const here = rows.filter((r) => r.hitStep === region.steps + 1)
        expect(rows.every((r) => r.hitStep > region.steps)).toBe(true)
        if (here.length > 0) {
          due.set(id, here)
        }
        const record = recordOf(region, id)
        hitBefore.set(id, record?.hit ?? 0)
        maskBefore.set(id, (record?.mask ?? 0) * 1e6 + (record?.cut ?? 0))
      }
    }
    region.step()
    const events = impactsOf(region.events.drain())
    if (!fires) {
      if (events.length > 0 || (planetLedger(region)?.impacts ?? 0) !== ledgerBefore) {
        run.strayEvents++
      }
      continue
    }
    let want = 0
    let lostWant = 0
    for (const [id, rows] of due) {
      const record = recordOf(region, id)
      const lost = region.bodies.indexOf(id) < 0 || (record?.mask ?? 0) * 1e6 + (record?.cut ?? 0) !== maskBefore.get(id)
      if (lost) {
        run.planetLost += rows.length
        lostWant += rows.length
        continue
      }
      const landing = rows.filter((r) => !r.shielded)
      want += landing.length
      run.hostFolds++
      run.landings += landing.length
      run.tier4 += landing.filter((r) => r.tier === 4).length
      run.showers += landing.filter((r) => r.shower).length
      const live = landing.filter((r) => r.bin >= Math.floor(timeBefore) - 2)
      if (JSON.stringify(events.filter((e) => e.hostId === id).map(sigOfEvent).sort()) !== JSON.stringify(live.map(sig).sort())) {
        run.eventMismatch++
      }
      if (landing.length > 0 && record?.hit !== hitCode(landing[landing.length - 1])) {
        run.hitMismatch++
      }
    }
    for (const id of ids) {
      if (!due.has(id) && region.bodies.indexOf(id) >= 0 && (recordOf(region, id)?.hit ?? 0) !== hitBefore.get(id)) {
        run.hitMismatch++
      }
    }
    const landed = (planetLedger(region)?.impacts ?? 0) - ledgerBefore
    if (landed < want || landed > want + lostWant) {
      run.ledgerMismatch++
    }
    REFRESH_EVERY.forEach((_every, p) => {
      for (const [id, rows] of due) {
        const watch = pools[p].get(id)
        const had = watch === undefined ? [] : rowsOf(watch)
        for (const r of rows) {
          const same = had.find((q) => q.key === r.key)
          if (same === undefined) {
            run.staleMissing[p]++
          } else if (same.hitStep !== r.hitStep) {
            run.staleWrongStep[p]++
          }
        }
        run.staleRows[p] += rows.length
      }
    })
  }
  expect(FOLD_STEPS).toBe(Math.round(1 / DT))
  return run
}

describe('the rows of the real game region against what the fold applies', () => {
  test('every seed from the bang (1 to 3 under LONG_GOLDEN): every hit any host takes was a row for a watch one step older, on its step, with its slot, tier, bin and stream', () => {
    const totals = { landings: 0, hostFolds: 0, showers: 0, tier4: 0, planetLost: 0 }
    for (const seed of FOLD_SEEDS) {
      const run = foldRun(seed, FOLD_SPAN)
      expect(run.strayEvents).toBe(0)
      expect(run.eventMismatch).toBe(0)
      expect(run.hitMismatch).toBe(0)
      expect(run.ledgerMismatch).toBe(0)
      REFRESH_EVERY.forEach((_every, p) => {
        expect(run.staleMissing[p]).toBe(0)
        expect(run.staleWrongStep[p]).toBe(0)
      })
      totals.landings += run.landings
      totals.hostFolds += run.hostFolds
      totals.showers += run.showers
      totals.tier4 += run.tier4
      totals.planetLost += run.planetLost
    }
    expect(totals.landings).toBeGreaterThan(MIN_LANDINGS)
    expect(totals.tier4).toBeGreaterThan(0)
  }, TIMEOUT)
})

interface Page {
  host: SimHost
  store: ImpactTablesStore
  pool: Map<number, ImpactWatch>
}

describe('the rows as the page receives them', () => {
  function pageRun(seed: number, perTick: number, ticks: number, policy: 'targeted' | 'sweep'): { steady: number; promised: number; mismatch: number; repointedLanded: number; repointedTicks: number } {
    const host = bangedHost(seed)
    host.speed = perTick
    const { region } = host
    const page: Page = { host, store: new ImpactTablesStore(), pool: new Map() }
    let current = -1
    let turn = 0
    const out = { steady: 0, promised: 0, mismatch: 0, repointedLanded: 0, repointedTicks: 0 }
    for (let t = 0; t < ticks; t++) {
      const ids = hostIds(region)
      for (const id of ids) {
        let watch = page.pool.get(id)
        if (watch === undefined) {
          watch = new ImpactWatch()
          watch.set(id, 0, false)
          page.pool.set(id, watch)
        }
        watch.refresh(region)
      }
      const preSteps = region.steps
      const before = page.store.host === current ? storeRows(page.store) : []
      const maskBefore = current >= 0 ? (recordOf(region, current)?.mask ?? 0) : 0
      let target = current
      if (policy === 'sweep') {
        target = ids.length === 0 ? -1 : ids[turn++ % ids.length]
      } else if (current < 0 || (page.pool.get(current)?.count ?? 0) === 0 || t % FOLD_STEPS === 0) {
        let bestStep = Infinity
        target = -1
        for (const id of ids) {
          for (const r of rowsOf(page.pool.get(id) as ImpactWatch)) {
            if (r.hitStep > preSteps && r.hitStep < bestStep && !r.shielded) {
              bestStep = r.hitStep
              target = id
            }
          }
        }
      }
      const changed = target !== current
      if (changed) {
        host.handle({ type: 'watchImpacts', hostId: target >= 0 ? target : null, slot: null, armed: false })
        current = target
      }
      host.advance(1000 / 30 + 1e-6, Infinity)
      const { frame, events } = host.snapshot()
      page.store.take(frame)
      if (current < 0) {
        continue
      }
      const heard = impactsOf(events, current)
      if (changed) {
        out.repointedTicks++
        out.repointedLanded += heard.length
        continue
      }
      const lost = region.bodies.indexOf(current) < 0 || (recordOf(region, current)?.mask ?? 0) !== maskBefore
      const due = before.filter((r) => r.hitStep > preSteps && r.hitStep <= region.steps && !r.shielded)
      out.steady++
      out.promised += due.length
      if (!lost && JSON.stringify(heard.map(sigOfEvent).sort()) !== JSON.stringify(due.map(sig).sort())) {
        out.mismatch++
      }
    }
    return out
  }

  test('a watch that stays on its host sees every landing in the rows of the frames before it, at one, three and seven steps a tick (three only, by default)', () => {
    let promised = 0
    for (const [seed, perTick, ticks] of PAGE_RUNS) {
      const run = pageRun(seed, perTick, ticks, 'targeted')
      expect(run.mismatch).toBe(0)
      promised += run.promised
    }
    expect(promised).toBeGreaterThan(MIN_PROMISED)
  }, TIMEOUT)

  test('a watch re-pointed every tick has no rows for its first tick: hits landing then are the only ones the frames never listed', () => {
    const run = pageRun(1, 1, SWEEP_TICKS, 'sweep')
    expect(run.mismatch).toBe(0)
    expect(run.repointedTicks).toBeGreaterThan(MIN_REPOINTED)
  }, TIMEOUT)
})

describe('the hold on the real game host', () => {
  const COUNT = 8
  const LEADS = [0, 1, 5, 40]

  test('armed on a slot, the clock stops the lead before the hit of every fall, whatever the lead of the watch, and every row of the fold lands on its step', () => {
    const host = bangedHost(1, { maxStepsPerTick: 1 })
    const { region } = host
    while (region.time < 120) {
      region.step()
    }
    host.handle({ type: 'setPace', scale: 1, player: true })
    host.speed = 8
    let held = 0
    let duplicates = 0
    for (let ep = 0; ep < COUNT; ep++) {
      const lead = LEADS[ep % LEADS.length]
      const fall = nextFall(region, lead + 2)
      expect(fall).not.toBeNull()
      const { hostId, rows, first } = fall as NonNullable<typeof fall>
      const fold = first.hitStep
      while (region.steps < fold - lead - 1) {
        region.step()
      }
      region.events.drain()
      const expected = rows.filter((r) => r.hitStep <= fold && r.hitStep > region.steps)
      duplicates += rows.filter((r) => r.hitStep === fold && r.slot === first.slot).length > 1 ? 1 : 0
      const store = new ImpactTablesStore()
      host.handle({ type: 'watchImpacts', hostId, slot: first.slot, armed: true })
      const landed: { step: number; sig: string }[] = []
      let sawHold = false
      for (let guard = 0; guard < 3000 && landed.length < expected.length; guard++) {
        const wasHeld = store.hold >= 0
        host.advance(wasHeld ? 1000 : 100, Infinity)
        const { frame, events } = host.snapshot()
        const shown = storeRows(store)
        store.take(frame)
        sawHold ||= frame.impactHold >= 0
        for (const e of impactsOf(events, hostId)) {
          landed.push({ step: region.steps, sig: sigOfEvent(e) })
          expect(shown.some((r) => sig(r) === sigOfEvent(e))).toBe(true)
        }
      }
      expect(landed.map((l) => l.sig).sort()).toEqual(expected.map(sig).sort())
      for (const l of landed) {
        expect(expected.find((r) => sig(r) === l.sig)?.hitStep).toBe(l.step)
      }
      held += sawHold ? 1 : 0
      host.handle({ type: 'watchImpacts', hostId: null, slot: null, armed: false })
      for (let i = 0; i < 12; i++) {
        region.step()
      }
    }
    expect(held).toBe(COUNT)
    expect(duplicates).toBeGreaterThan(0)
  }, TIMEOUT)
})

describe('the hand against the rows', () => {
  function sendShield(host: SimHost, hostId: number, slot: number, seq: number): { fromBin: number } {
    const { region } = host
    const target = { hostId, sysId: (recordOf(region, hostId) as NonNullable<ReturnType<typeof recordOf>>).sysId, slot, moon: -1 }
    const preview = handPreview(region, seq, 'shield', target, 0, 0)
    expect(preview.refusal).toBe(0)
    const shield = preview.shield as NonNullable<typeof preview.shield>
    host.handle({ type: 'command', command: { type: 'hand', seq, power: 'shield', ...target, arg: shield.fromBin, expect: [...preview.key] } })
    return { fromBin: shield.fromBin }
  }

  function readied(): SimHost {
    const host = bangedHost(1, { maxStepsPerTick: 1 })
    while (host.region.time < 120) {
      host.region.step()
    }
    host.handle({ type: 'setPace', scale: 1, player: true })
    host.speed = 8
    return host
  }

  test('KNOWN DIVERGENCE, pinned as it is today and to be flipped by a fix: a shield used during the hold folds the closed bins at once (the catch-up), so the held hit lands that moment, before its row hitStep, and the clock is released', () => {
    const host = readied()
    const { region } = host
    const fall = nextFall(region, 2) as NonNullable<ReturnType<typeof nextFall>>
    const { hostId, first } = fall
    while (region.steps < first.hitStep - 1) {
      region.step()
    }
    region.events.drain()
    host.handle({ type: 'watchImpacts', hostId, slot: first.slot, armed: true })
    const store = new ImpactTablesStore()
    let guard = 0
    while (guard++ < 40 && store.hold < 0) {
      host.advance(100, Infinity)
      store.take(host.snapshot().frame)
    }
    expect(store.hold).toBeGreaterThanOrEqual(0)
    expect(region.steps).toBe(first.hitStep - 1)
    expect(store.indexOfKey(store.hold)).toBeGreaterThanOrEqual(0)
    sendShield(host, hostId, first.slot, 1)
    host.advance(1000, Infinity)
    const { frame, events } = host.snapshot()
    store.take(frame)
    expect(handStateOf(region).last).toEqual([1, 1, 0])
    expect(impactsOf(events, hostId).map(sigOfEvent)).toContain(sig(first))
    expect(region.steps).toBeLessThan(first.hitStep)
    expect(frame.impactHold).toBe(-1)
    expect(store.indexOfKey(first.key)).toBe(-1)
  }, TIMEOUT)

  test('after a shield, the first frame already flags a row of that slot inside its window, and that hit never lands', () => {
    const host = readied()
    const { region } = host
    let found: { hostId: number; shielded: Row; fromBin: number } | null = null
    for (let guard = 0; guard < 400 && found === null; guard++) {
      for (let i = 0; i < 7; i++) {
        region.step()
      }
      const probe = new ImpactWatch()
      for (const hostId of hostIds(region)) {
        probe.set(hostId, null, false)
        probe.refresh(region)
        const next = rowsOf(probe).find((r) => r.bin >= Math.floor(region.time) + 1 && !r.shielded)
        if (next !== undefined && found === null) {
          found = { hostId, shielded: next, fromBin: Math.floor(region.time) + 1 }
        }
      }
    }
    const { hostId, shielded } = found as NonNullable<typeof found>
    region.events.drain()
    host.handle({ type: 'watchImpacts', hostId, slot: shielded.slot, armed: false })
    host.advance(1000 / 30 + 1e-6, Infinity)
    const store = new ImpactTablesStore()
    store.take(host.snapshot().frame)
    expect(storeRows(store).find((r) => r.key === shielded.key)?.shielded).toBe(false)
    sendShield(host, hostId, shielded.slot, 1)
    host.advance(1000 / 30 + 1e-6, Infinity)
    const { frame } = host.snapshot()
    store.take(frame)
    expect(handStateOf(region).last).toEqual([1, 1, 0])
    expect(frame.impactCount).toBeGreaterThanOrEqual(0)
    expect(storeRows(store).find((r) => r.key === shielded.key)?.shielded).toBe(true)
    const ledgerBefore = planetLedger(region)?.impacts ?? 0
    let landed = 0
    for (let s = 0; s < 150 && region.steps < shielded.hitStep + 1; s++) {
      region.step()
      landed += impactsOf(region.events.drain(), hostId).filter((e) => sigOfEvent(e) === sig(shielded)).length
    }
    expect(landed).toBe(0)
    expect((planetLedger(region)?.impacts ?? 0) - ledgerBefore).toBeGreaterThanOrEqual(0)
  }, TIMEOUT)
})
