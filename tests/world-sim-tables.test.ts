import { describe, expect, test } from 'bun:test'
import { setWorldsBudget, tapWorldRows, worldDigestOf, WORLD_CITY_NAMES, WORLD_COUNTRY_NAMES, WORLD_REGION_NAMES, WORLD_ROW_NAMES, type WorldRecord } from '../src/features/worlds'
import { worldHooksOf } from '../src/dev/worldHooks'
import { isLandRow } from '../src/features/worlds/landRow'
import { WORLD } from '../src/systems/world/config'
import { COL } from '../src/systems/world/script'
import { SimClient } from '../src/worker/client'
import { frameTransferables, type FrameData, type WorkerSave } from '../src/worker/protocol'
import { unpackSimState } from '../src/save/packed'
import { SimHost } from '../src/worker/simHost'
import { WorldTablesStore } from '../src/worker/worldTables'
import { homeSetUp, HOMES, plainTo, recordsOf } from './helpers/worldSim'

const TIMEOUT = 300_000
const STEPS = 900

function frameOf(host: ReturnType<typeof homeSetUp>['host']): FrameData {
  return host.snapshot().frame
}

describe('the script queue', () => {
  test('at 1 tick a step a whole arc lands in one step, and every row leaves its queue in order, none lost', () => {
    const { host } = homeSetUp()
    setWorldsBudget(host.region, 1)
    const pushed = new Map<WorldRecord, number[][]>()
    let inStep = new Map<WorldRecord, number>()
    let mostInStep = 0
    tapWorldRows(host.region, (record, row) => {
      if (isLandRow(row)) {
        return
      }
      const list = pushed.get(record) ?? []
      list.push(row)
      pushed.set(record, list)
      inStep.set(record, (inStep.get(record) ?? 0) + 1)
    })
    let longest = 0
    const goal = host.region.steps + STEPS
    while (host.region.steps < goal) {
      inStep = new Map()
      host.region.step()
      for (const n of inStep.values()) {
        mostInStep = Math.max(mostInStep, n)
      }
      for (const record of recordsOf(host)) {
        const all = pushed.get(record) ?? []
        const q = record.world.queue.filter((row) => !isLandRow(row))
        longest = Math.max(longest, q.length)
        const consumed = all.length - q.length
        expect(consumed).toBeGreaterThanOrEqual(0)
        q.forEach((row, i) => expect(row).toBe(all[consumed + i]))
        if (consumed > 0) {
          expect(record.world.row).toBe(all[consumed - 1])
        }
        for (let i = 1; i < all.length; i++) {
          expect(all[i][COL.year]).toBeGreaterThanOrEqual(all[i - 1][COL.year])
        }
      }
    }
    worldDigestOf(host.region)
    for (const record of recordsOf(host)) {
      expect(record.world.queue.filter((row) => !isLandRow(row)).length).toBe(0)
      expect(record.world.row).toBe(pushed.get(record)!.at(-1)!)
    }
    expect(mostInStep).toBeGreaterThan(16)
    expect(longest).toBeGreaterThan(16)
    console.log(`script queue: most rows into one world in one step ${mostInStep}, longest queue at budget 1 ${longest}`)
  }, TIMEOUT)
})

describe('the world tables', () => {
  test('rows when a world changed, the watched detail, snapshots on request, and nothing when nothing changed', () => {
    const { host, homes } = homeSetUp()
    plainTo(host, host.region.steps + STEPS)
    const store = new WorldTablesStore()
    const first = frameOf(host)
    store.take(first)
    expect(frameTransferables(first)).toHaveLength(53)
    expect(first.worldRows.length).toBe(HOMES * WORLD_ROW_NAMES.length)
    expect(first.worldDetailCiv).toBe(-1)
    const idle = frameOf(host)
    for (const table of [idle.worldRows, idle.worldRegions, idle.worldCountries, idle.worldCities, idle.worldWars, idle.worldLog, idle.worldSnapshots]) {
      expect(table.length).toBe(0)
    }
    expect(idle.worldStamp).toBe(first.worldStamp)
    store.take(idle)
    expect(store.rows.length).toBe(HOMES * WORLD_ROW_NAMES.length)
    host.handle({ type: 'watchWorld', world: { sysId: homes[1].sysId, slot: homes[1].slot } })
    host.handle({ type: 'worldLookBack', civ: 1 })
    const watched = frameOf(host)
    store.take(watched)
    expect(watched.worldRegions.length).toBe(WORLD.regions * WORLD_REGION_NAMES.length)
    expect(store.detail?.civ).toBe(watched.worldDetailCiv)
    expect(watched.worldCountries.length % WORLD_COUNTRY_NAMES.length).toBe(0)
    expect(watched.worldCities.length).toBeGreaterThan(0)
    expect(watched.worldCities.length % WORLD_CITY_NAMES.length).toBe(0)
    expect(store.snapshots?.civ).toBe(1)
    expect(store.snapshots?.snaps.length).toBeGreaterThan(0)
    const hooks = worldHooksOf({ worlds: store, watchWorld: () => {}, worldLookBack: () => {} })
    const read = hooks.worlds().worlds
    expect(read).toHaveLength(HOMES)
    const record = recordsOf(host).find((r) => r.civ === store.detail?.civ)!
    const mine = read.find((row) => row.civ === record.civ)!
    expect(mine.sysId).toBe(record.key.sysId)
    expect(mine.landClass).toBe(record.key.cls)
    expect(mine.cities).toBe(record.world.cities.filter((c) => c.diedAt < 0).length)
    expect(hooks.worldDetail()?.cities.map((c) => c.id)).toEqual(record.world.cities.map((c) => c.id))
    const after = frameOf(host)
    expect(after.worldRegions.length).toBe(0)
    expect(after.worldSnapCiv).toBe(-1)
  }, TIMEOUT)

  test('the inline host takes watchWorld, serves the tables through the client, and its saved worlds equal a plain run', async () => {
    const { host, homes } = homeSetUp()
    plainTo(host, host.region.steps + 200)
    const save = host.takeSave(0)
    const client = SimClient.create(host.region.seed, { inline: true, resume: { snapshot: save.snapshot, host: save.host } })
    try {
      client.watchWorld({ sysId: homes[0].sysId, slot: homes[0].slot })
      const until = performance.now() + 20_000
      while ((client.worlds.detail === null || client.worlds.rows.length === 0) && performance.now() < until) {
        await new Promise((resolve) => setTimeout(resolve, 20))
      }
      expect(client.worlds.rows.length).toBe(HOMES * WORLD_ROW_NAMES.length)
      expect(client.worlds.detail?.regions.length).toBe(WORLD.regions * WORLD_REGION_NAMES.length)
      client.setSpeed(8)
      const later = save.steps + 120
      let got: WorkerSave | null = null
      client.onSave = (s) => {
        got = s
      }
      while ((got === null || (got as WorkerSave).steps < later) && performance.now() < until + 60_000) {
        if (client.latest !== null && client.latest.steps >= later && got === null) {
          client.requestSave()
        }
        await new Promise((resolve) => setTimeout(resolve, 20))
      }
      expect(got).not.toBeNull()
      const inline = await unpackSimState((got as unknown as WorkerSave).packed)
      const back = new SimHost({ seed: host.region.seed, threads: 0, resume: { snapshot: inline.snapshot, host: inline.host } })
      const plain = new SimHost({ seed: host.region.seed, threads: 0, resume: { snapshot: structuredClone(save.snapshot), host: save.host } })
      plainTo(plain, (got as unknown as WorkerSave).steps)
      expect(back.region.steps).toBe(plain.region.steps)
      expect(worldDigestOf(back.region)).toBe(worldDigestOf(plain.region))
    } finally {
      client.dispose()
    }
  }, TIMEOUT)
})
