import { describe, expect, test } from 'bun:test'
import { fallEraOf } from '../src/features/worlds/frame'
import { touchRecord, touchWorlds, worldsStateOf } from '../src/features/worlds/state'
import { WORLD_REGION_NAMES, WORLD_ROW_NAMES } from '../src/features/worlds'
import { SNAP } from '../src/systems/world/config'
import { WorldTablesStore } from '../src/worker/worldTables'
import { homeSetUp, plainTo, recordsOf } from './helpers/worldSim'

const TIMEOUT = 300_000
const FED = WORLD_REGION_NAMES.indexOf('fedAt')
const FALL_AT = WORLD_ROW_NAMES.indexOf('fallAt')
const FALL_ERA = WORLD_ROW_NAMES.indexOf('fallEra')

describe('the world tables carry fedAt and the Fall (LB-133)', () => {
  test('layout: fedAt is the ninth region column, fallAt and fallEra world-row columns 20 and 21, then the own id of the record', () => {
    expect(WORLD_REGION_NAMES.length).toBe(9)
    expect(FED).toBe(8)
    expect(WORLD_ROW_NAMES.length).toBe(23)
    expect([FALL_AT, FALL_ERA]).toEqual([20, 21])
    expect(WORLD_ROW_NAMES.indexOf('rec')).toBe(22)
  })

  test('a famine start and end, and the year and era of the Fall, reach the page exactly however old they are', () => {
    const { host, homes } = homeSetUp()
    plainTo(host, host.region.steps + 600)
    const records = recordsOf(host)
    const target = records[1]
    const other = records[0]
    expect(target.world.fallAt).toBe(-1)
    target.world.fedAt[5] = 123456
    target.world.hungerAt[5] = 100000
    target.world.fallAt = 7777
    target.world.snaps.era.push({ year: 7777, kind: SNAP.fall, era: 4, stage: 2, ticks: 1, data: '' })
    other.world.fallAt = 8888
    touchRecord(target)
    touchWorlds(worldsStateOf(host.region))
    host.handle({ type: 'watchWorld', world: { sysId: homes[1].sysId, slot: homes[1].slot } })
    const frame = host.snapshot().frame
    const store = new WorldTablesStore()
    store.take(frame)
    const width = WORLD_ROW_NAMES.length
    const at = (civ: number): number => {
      for (let o = 0; o < store.rows.length; o += width) {
        if (store.rows[o] === civ) {
          return o
        }
      }
      throw new Error('no row')
    }
    expect([store.rows[at(target.civ) + FALL_AT], store.rows[at(target.civ) + FALL_ERA]]).toEqual([7777, 4])
    expect([store.rows[at(other.civ) + FALL_AT], store.rows[at(other.civ) + FALL_ERA]]).toEqual([8888, -1])
    const none = records.find((r) => r !== target && r !== other)!
    expect([store.rows[at(none.civ) + FALL_AT], store.rows[at(none.civ) + FALL_ERA]]).toEqual([-1, -1])
    expect(store.detail?.civ).toBe(target.civ)
    const regions = store.detail!.regions
    const cols = WORLD_REGION_NAMES.length
    expect(regions[5 * cols + FED]).toBe(123456)
    expect(regions[5 * cols + WORLD_REGION_NAMES.indexOf('hungerAt')]).toBe(100000)
    expect(regions[6 * cols + FED]).toBe(-1)
  }, TIMEOUT)

  test('the era a Fall left is the newest Fall picture of that year, and -1 once the era book has dropped it', () => {
    const { host } = homeSetUp()
    plainTo(host, host.region.steps + 300)
    const world = recordsOf(host)[0].world
    world.snaps.era = [
      { year: 10, kind: SNAP.fall, era: 2, stage: 1, ticks: 1, data: '' },
      { year: 30, kind: SNAP.fall, era: 3, stage: 2, ticks: 2, data: '' },
      { year: 40, kind: SNAP.era, era: 5, stage: 3, ticks: 3, data: '' },
    ]
    world.fallAt = 30
    expect(fallEraOf(world)).toBe(3)
    world.fallAt = 10
    expect(fallEraOf(world)).toBe(2)
    world.fallAt = 20
    expect(fallEraOf(world)).toBe(-1)
    world.fallAt = -1
    expect(fallEraOf(world)).toBe(-1)
  }, TIMEOUT)
})
